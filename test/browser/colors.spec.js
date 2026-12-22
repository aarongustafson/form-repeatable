import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { expectNativeFocus, readDemoStyles } from './demo-fixture.js';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		localStorage.setItem('web-component-demo-tabs', 'off');
	});
	await page.route(
		'https://cdn.jsdelivr.net/npm/microlighter@2.2.0/dist/**',
		(route) => route.abort(),
	);
	await page.route(
		'https://cdn.jsdelivr.net/npm/@aarongustafson/tabbed-interface@3.2.0/**',
		async (route) => {
			const name = new URL(route.request().url()).pathname
				.split('/')
				.at(-1);
			expect(['define.js', 'tabbed-interface.js']).toContain(name);
			await route.fulfill({
				contentType: 'text/javascript',
				body: await readFile(
					new URL(
						`../../node_modules/@aarongustafson/tabbed-interface/${name}`,
						import.meta.url,
					),
					'utf8',
				),
			});
		},
	);
});

const source = await readFile(
	new URL('../../form-repeatable.js', import.meta.url),
	'utf8',
);
const demoCSS = await readDemoStyles('index.html');
const definitionSource = await readFile(
	new URL('../../define.js', import.meta.url),
	'utf8',
);
const readme = await readFile(
	new URL('../../README.md', import.meta.url),
	'utf8',
);
const tokens = [
	'Canvas',
	'CanvasText',
	'ButtonFace',
	'ButtonText',
	'Field',
	'FieldText',
];
// The study's 62 observations reduce to these 19 token palettes.
// Substitution checks authored CSS, not actual forced-color repainting.
const palettes = [
	['#ffffff', '#000000', '#efefef', '#000000', '#ffffff', '#000000'],
	['#121212', '#ffffff', '#6b6b6b', '#ffffff', '#3b3b3b', '#ffffff'],
	['#ffffff', '#000000', '#e9e9ed', '#000000', '#ffffff', '#000000'],
	['#1c1b22', '#fbfbfe', '#2b2a33', '#fbfbfe', '#2b2a33', '#fbfbfe'],
	['#ffffff', '#000000', '#c0c0c0', '#000000d8', '#ffffff', '#000000d8'],
	['#1e1e1e', '#ffffff', '#ffffff3f', '#ffffffd8', '#ffffff3f', '#ffffffd8'],
	['#ffffff', '#000000', '#f0f0f0', '#000000', '#ffffff', '#000000'],
	['#202020', '#ffffff', '#202020', '#ffffff', '#202020', '#ffffff'],
	['#fffaef', '#3d3d3d', '#fffaef', '#202020', '#fffaef', '#3d3d3d'],
	['#2d3236', '#ffffff', '#2d3236', '#b6f6f0', '#2d3236', '#ffffff'],
	['#000000', '#ffffff', '#000000', '#ffee32', '#000000', '#ffffff'],
	['#000000', '#ffffff', '#000000', '#ffee32', '#000000', '#ffee32'],
	['#2d3236', '#ffffff', '#2d3236', '#b6f6f0', '#2d3236', '#b6f6f0'],
	['#fffaef', '#3d3d3d', '#fffaef', '#202020', '#fffaef', '#202020'],
	['#ffffff', '#000000', '#c0c0c0', '#000000', '#ffffff', '#000000'],
	['#000000', '#ffffff', '#c0c0c0', '#000000', '#ffffff', '#000000'],
	['#ffffff', '#000000', '#ffffff', '#000000d8', '#ffffff', '#000000d8'],
	['#282828', '#ffffff', '#202020', '#ffffff', '#202020', '#ffffff'],
	['#202020', '#ffffff', '#00000000', '#ffffff', '#00000000', '#ffffff'],
];

function substitute(css, palette) {
	const colors = Object.fromEntries(
		tokens.map((token, index) => [token, palette[index]]),
	);
	return css.replace(
		/\b(CanvasText|Canvas|ButtonFace|ButtonText|FieldText|Field)\b/g,
		(token) => colors[token],
	);
}

async function measurements(locator) {
	return locator.evaluate((element) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (!context) throw new Error('Canvas measurement unavailable.');
		const pixel = () => [...context.getImageData(0, 0, 1, 1).data];
		const paint = (color) => {
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			return pixel();
		};
		const parent = (node) => node.parentElement || node.getRootNode().host;
		const background = (node) => {
			context.clearRect(0, 0, 1, 1);
			const ancestors = [];
			for (; node; node = parent(node)) ancestors.unshift(node);
			for (const ancestor of ancestors) {
				const style = getComputedStyle(ancestor);
				if (style.opacity !== '1')
					throw new Error('Opacity would require group compositing.');
				paint(style.backgroundColor);
				if (style.backgroundImage !== 'none') {
					const wash = style.backgroundImage.match(
						/^linear-gradient\((.+), \1\)$/,
					);
					if (!wash)
						throw new Error(
							`Unsupported background: ${style.backgroundImage}`,
						);
					paint(wash[1]);
				}
			}
			if (pixel()[3] !== 255)
				throw new Error('Expected opaque measurement surface.');
			return pixel();
		};
		const luminance = (rgb) =>
			rgb.slice(0, 3).reduce((sum, channel, index) => {
				const value = channel / 255;
				return (
					sum +
					(value <= 0.04045
						? value / 12.92
						: ((value + 0.055) / 1.055) ** 2.4) *
						[0.2126, 0.7152, 0.0722][index]
				);
			}, 0);
		const ratio = (a, b) => {
			const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
			return (values[0] + 0.05) / (values[1] + 0.05);
		};
		const style = getComputedStyle(element);
		const fill = background(element);
		const foreground = paint(style.color);
		const surround = background(parent(element));
		background(element);
		const border = paint(style.borderTopColor);
		const paintsBorder =
			parseFloat(style.borderTopWidth) > 0 &&
			!['none', 'hidden'].includes(style.borderTopStyle);
		return {
			text: ratio(foreground, fill),
			boundary: Math.max(
				ratio(fill, surround),
				paintsBorder ? ratio(border, surround) : 1,
			),
		};
	});
}

async function demo(page, name = 'index.html') {
	await page.route('https://esm.sh/**', (route) =>
		route.fulfill({ contentType: 'text/javascript', body: source }),
	);
	await page.route('https://unpkg.com/**', (route) =>
		route.fulfill({
			contentType: 'text/javascript',
			body: definitionSource.replace(
				"'./form-repeatable.js'",
				"'http://127.0.0.1:4179/form-repeatable.js'",
			),
		}),
	);
	await page.goto(`/demo/${name}`);
	await expect(page.locator('#demo-tabs-controls')).toBeVisible();
	await expect(
		page
			.locator('form-repeatable')
			.first()
			.getByRole('button', { name: /Add/ })
			.last(),
	).toBeVisible();
}

for (const example of ['live', 'copyable', 'README']) {
	test(`${example}: custom Remove text and its necessary boundary have sufficient contrast`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1400, height: 900 });
		await demo(page);
		const host = page.locator('#styled-form form-repeatable');
		if (example !== 'live') {
			const css =
				example === 'README'
					? readme.match(/```css\n([\s\S]*?)```/)[1]
					: (
							await page
								.locator('pre code')
								.filter({
									hasText:
										'form-repeatable.custom::part(button)',
								})
								.textContent()
						).match(/<style>([\s\S]*?)<\/style>/)[1];
			await page.addStyleTag({
				content: css.replace(
					/form-repeatable\.custom/g,
					'body[data-repeatable-showcase] form-repeatable.custom',
				),
			});
		}
		const add = host.getByRole('button', {
			name: 'Add Another',
			exact: true,
		});
		expect((await measurements(add)).text).toBeGreaterThanOrEqual(4.5);
		expect((await measurements(add)).boundary).toBeGreaterThanOrEqual(3);
		await add.hover();
		await expect(add).toHaveCSS('opacity', '1');
		expect((await measurements(add)).text).toBeGreaterThanOrEqual(4.5);
		await add.click();
		const remove = host.getByRole('button', {
			name: 'Remove Task 1',
			exact: true,
		});
		expect((await measurements(remove)).text).toBeGreaterThanOrEqual(4.5);
		expect((await measurements(remove)).boundary).toBeGreaterThanOrEqual(3);
		await remove.hover();
		await expect(remove).toHaveCSS('opacity', '1');
		expect((await measurements(remove)).text).toBeGreaterThanOrEqual(4.5);
	});
}

test('copyable styling stacks controls in a narrow panel on a wide viewport', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1400, height: 900 });
	await demo(page);
	const snippet = await page
		.locator('#styled-buttons pre code')
		.textContent();
	await page.route('**/test/copyable-layout', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Copied styling</title>
				<style>
					.repeatable-panel { inline-size: 360px; }
					input { inline-size: 100%; box-sizing: border-box; }
				</style>
				<script type="module" src="/define.js"></script>
				${snippet}</html>`,
		}),
	);

	await page.goto('/test/copyable-layout');
	const host = page.locator('form-repeatable');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await expect
		.poll(() =>
			host.evaluate((element) => {
				const panel = element
					.closest('.repeatable-panel')
					.getBoundingClientRect();
				const group =
					element.shadowRoot.querySelector('[part="group"]');
				const input = group
					.querySelector('input')
					.getBoundingClientRect();
				const remove = group
					.querySelector('button')
					.getBoundingClientRect();
				return (
					input.width >= 120 &&
					input.right <= panel.right &&
					remove.top >= input.bottom &&
					remove.right <= panel.right
				);
			}),
		)
		.toBe(true);
});

test('copied esm.sh code includes its registration prerequisites', async ({
	page,
}) => {
	await demo(page, 'esm.html');
	const snippet = await page
		.locator('#contact-emails pre code')
		.textContent();
	await page.route('**/test/copied-esm', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Copied CDN example</title>${snippet}</html>`,
		}),
	);
	await page.goto('/test/copied-esm');
	await expect(
		page
			.locator('form-repeatable')
			.getByRole('button', { name: 'Add Another', exact: true }),
	).toBeVisible();
});

test('all 19 palettes preserve page, adopted styles, controls and status contrast', async ({
	page,
}) => {
	test.setTimeout(60_000);
	await page.setViewportSize({ width: 1400, height: 900 });
	await demo(page);
	const hosts = page.locator('form-repeatable');
	const colorVariants = page.locator(
		'#basic-form form-repeatable, #styled-form form-repeatable',
	);
	for (const host of await colorVariants.all()) {
		const add = host.locator('[part~="add-button"]');
		if (await add.count()) await add.click();
	}
	const sheets = await hosts
		.first()
		.evaluate((host) =>
			host.shadowRoot.adoptedStyleSheets.map((sheet) =>
				[...sheet.cssRules].map((rule) => rule.cssText).join('\n'),
			),
		);
	for (const [index, palette] of palettes.entries()) {
		const style = await page.addStyleTag({
			content: substitute(demoCSS, palette),
		});
		await hosts.evaluateAll(
			(elements, css) => {
				for (const host of elements)
					host.shadowRoot.adoptedStyleSheets.forEach((sheet, index) =>
						sheet.replaceSync(css[index]),
					);
			},
			sheets.map((css) => substitute(css, palette)),
		);
		for (const selector of [
			'.demo-section > p',
			'.output',
			'.info-box',
			'.api-reference',
			'footer',
			'pre code',
		]) {
			for (const element of await page.locator(selector).all())
				expect(
					(await measurements(element)).text,
					`palette ${index}: ${selector}`,
				).toBeGreaterThanOrEqual(4.5);
		}
		for (const host of await colorVariants.all()) {
			for (const control of await host
				.locator(
					'input:not([type=checkbox],[type=radio]), select, textarea, button',
				)
				.all()) {
				if (!(await control.isVisible())) continue;
				expect(
					(await measurements(control)).text,
					`palette ${index}: control text`,
				).toBeGreaterThanOrEqual(4.5);
				expect(
					(await measurements(control)).boundary,
					`palette ${index}: control edge`,
				).toBeGreaterThanOrEqual(3);
				if (
					await control.evaluate(
						(element) => element.tagName === 'BUTTON',
					)
				) {
					await control.hover();
					await expect(control).toHaveCSS('opacity', '1');
					expect(
						(await measurements(control)).text,
						`palette ${index}: hover text`,
					).toBeGreaterThanOrEqual(4.5);
					expect(
						(await measurements(control)).boundary,
						`palette ${index}: hover edge`,
					).toBeGreaterThanOrEqual(3);
				}
			}
		}
		await style.evaluate((element) => element.remove());
	}
});

for (const scheme of ['light', 'dark']) {
	test(`${scheme}: native control pair contrast`, async ({
		page,
		browserName,
	}) => {
		test.fail(
			browserName === 'webkit' &&
				process.platform === 'linux' &&
				scheme === 'dark',
			'Known bundled Ubuntu WebKit native dark ButtonText/ButtonFace limitation.',
		);
		await page.emulateMedia({ colorScheme: scheme });
		await demo(page);
		const probe = await page.locator('body').evaluateHandle((body) => {
			const span = document.createElement('span');
			span.style.cssText = 'background:ButtonFace;color:ButtonText';
			body.append(span);
			return span;
		});
		expect((await measurements(probe)).text).toBeGreaterThanOrEqual(4.5);
	});

	test(`${scheme}: native field and generated button focus remain visible`, async ({
		page,
		browserName,
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await demo(page);
		const host = page.locator('#basic-form form-repeatable');
		const input = host.getByRole('textbox', {
			name: 'Stop 1',
			exact: true,
		});
		await expectNativeFocus(input);
		await page.keyboard.press(
			browserName === 'webkit' && process.platform === 'darwin'
				? 'Alt+Tab'
				: 'Tab',
		);
		const add = host.getByRole('button', {
			name: 'Add Another',
			exact: true,
		});
		await expect(add).toBeFocused();
		await expectNativeFocus(add);
		await expect(add).toHaveCSS('opacity', '1');
		await page.keyboard.press('Space');
		await expect(host.getByRole('textbox')).toHaveCount(2);
		await expect(
			host.getByRole('button', { name: 'Add Another', exact: true }),
		).toBeFocused();
		await expect(
			host.getByRole('button', { name: 'Add Another', exact: true }),
		).toBeInViewport();
	});
}

test('native form values, labels, min/max and event feedback survive add/remove', async ({
	page,
}) => {
	await demo(page);
	const host = page.locator('#basic-form form-repeatable');
	await host
		.getByRole('textbox', { name: 'Stop 1', exact: true })
		.fill('London');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await host
		.getByRole('textbox', { name: 'Stop 2', exact: true })
		.fill('Paris');
	expect(
		await page
			.locator('#basic-form')
			.evaluate((form) => new FormData(form).getAll('stops[]')),
	).toEqual(['London', 'Paris']);
	await host
		.getByRole('button', { name: 'Remove Stop 2', exact: true })
		.click();
	await expect(
		host.getByRole('textbox', { name: 'Stop 1', exact: true }),
	).toHaveValue('London');
	await expect(host.locator('[part~="remove-button"]')).toHaveCount(0);
	await expect(
		host.getByRole('button', { name: 'Add Another', exact: true }),
	).toBeFocused();
	await host.evaluate((element) => {
		element.max = 2;
	});
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await expect(host.locator('[part~="add-button"]')).toHaveCount(0);
	await expect(
		host.getByRole('button', { name: 'Remove Stop 2', exact: true }),
	).toBeFocused();
	const events = page.locator('#event-repeatable');
	await events
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await expect(page.locator('#event-log')).toContainText(
		'form-repeatable:added - Group count: 2',
	);
	await events
		.getByRole('button', { name: 'Remove Ingredient 2', exact: true })
		.click();
	await expect(page.locator('#event-log')).toContainText(
		'form-repeatable:removed - Group count: 1',
	);
});

test('rerenders retain field focus and choose an adjacent Remove action', async ({
	page,
}) => {
	await demo(page);
	const host = page.locator('#basic-form form-repeatable');
	const input = host.getByRole('textbox', { name: 'Stop 1', exact: true });
	await input.fill('Oslo');
	await host.evaluate((element) => {
		element.addLabel = 'Add stop';
	});
	await expect(input).toBeFocused();
	await expect(input).toHaveValue('Oslo');
	const phones = page.locator('#prepopulated-form form-repeatable');
	await phones
		.getByRole('button', { name: 'Remove Phone 1', exact: true })
		.click();
	await expect(
		phones.getByRole('button', { name: 'Remove Phone 1', exact: true }),
	).toBeFocused();
	await expect(
		phones.getByRole('textbox', { name: 'Phone 1', exact: true }),
	).toHaveValue('555-0101');
});

test('form-data output renders entered markup as literal text', async ({
	page,
}) => {
	await demo(page);
	const value = '<img src=x onerror=alert(1)>';
	await page.locator('#event-name').fill(value);
	await page
		.locator('#combined-form form-repeatable')
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await expect(page.locator('#combined-output img')).toHaveCount(0);
	await expect(page.locator('#combined-output pre')).toContainText(value);
});

test('submission and reset show current values without restoring removed groups', async ({
	page,
}) => {
	await demo(page);
	const form = page.locator('#combined-form');
	const host = form.locator('form-repeatable');
	await form.locator('#event-name').fill('Field trip');
	await form.locator('#event-date').fill('2026-12-01');
	await host
		.getByRole('textbox', { name: 'Attendee 1', exact: true })
		.fill('Ada');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await host
		.getByRole('textbox', { name: 'Attendee 2', exact: true })
		.fill('Grace');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await host
		.getByRole('textbox', { name: 'Attendee 3', exact: true })
		.fill('Linus');
	await host
		.getByRole('button', { name: 'Remove Attendee 1', exact: true })
		.click();
	await form
		.getByRole('button', { name: 'Register Event', exact: true })
		.click();
	await expect(page.locator('#combined-output pre')).toContainText('Grace');
	await form.getByRole('button', { name: 'Reset form', exact: true }).click();
	await expect(host.getByRole('textbox', { name: /Attendee/ })).toHaveCount(
		2,
	);
	await expect(
		host.getByRole('textbox', { name: 'Attendee 1', exact: true }),
	).toHaveValue('');
	await expect(page.locator('#combined-output pre')).not.toContainText(
		'Grace',
	);
	expect(
		await form.evaluate((element) =>
			new FormData(element).getAll('attendees[]'),
		),
	).toEqual(['', '']);
});

test('translated actions keep contextual names and keyboard focus', async ({
	page,
}) => {
	await demo(page);
	const example = page.locator('#spanish-labels');
	const host = example.locator('form-repeatable');
	const add = host.getByRole('button', {
		name: 'Añadir parada',
		exact: true,
	});
	await add.focus();
	await expect(add).toBeFocused();
	await page.keyboard.press('Space');
	await expect(add).toBeFocused();
	const remove = host.getByRole('button', {
		name: 'Quitar Parada 2',
		exact: true,
	});
	await remove.focus();
	await page.keyboard.press('Enter');
	await expect(
		host.getByRole('textbox', { name: 'Parada 1', exact: true }),
	).toBeVisible();
	await expect(add).toBeFocused();
});

for (const [file, fragment] of [
	['index.html', 'travel-stops'],
	['index.html', 'education-history'],
	['index.html', 'spanish-labels'],
	['esm.html', 'contact-emails'],
	['unpkg.html', 'limited-emails'],
]) {
	test(`${file}#${fragment}: native fragment navigation reaches the example`, async ({
		browser,
	}) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		try {
			const page = await context.newPage();
			await page.goto(`/demo/${file}#${fragment}`);
			const example = page.locator(`#${fragment}`);
			await expect(example).toBeInViewport();
			await expect(example.locator('h2, h3').first()).toBeVisible();
			if (fragment === 'spanish-labels') {
				const field = example.getByRole('textbox', {
					name: 'Parada 1',
					exact: true,
				});
				await field.fill('Madrid');
				await expect(field).toHaveValue('Madrid');
			}
		} finally {
			await context.close();
		}
	});
}

test('forced colors retain automatic adjustment, names, native focus and usable controls', async ({
	page,
	browserName,
}) => {
	test.skip(
		browserName !== 'chromium',
		'Only Chromium supports forced-color emulation.',
	);
	await page.emulateMedia({ forcedColors: 'active' });
	await demo(page);
	const host = page.locator('#styled-form form-repeatable');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	await host.getByRole('textbox').first().focus();
	await page.keyboard.press('Tab');
	for (const button of await host.getByRole('button').all()) {
		await button.focus();
		await expect(button).toHaveCSS('forced-color-adjust', 'auto');
		await expectNativeFocus(button);
		await expect(button).toHaveCSS('opacity', '1');
		expect((await measurements(button)).text).toBeGreaterThanOrEqual(4.5);
		expect((await measurements(button)).boundary).toBeGreaterThanOrEqual(3);
	}
});

test('increased contrast retains full-strength supporting text', async ({
	page,
}) => {
	await page.emulateMedia({ contrast: 'more' });
	await demo(page);
	const color = await page
		.locator('body')
		.evaluate((body) => getComputedStyle(body).color);
	await expect(page.locator('footer')).toHaveCSS('color', color);
});

test('narrow custom groups give fields usable width and place Remove below them', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 900 });
	await demo(page);
	const host = page.locator('#styled-form form-repeatable');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	for (const group of await host.locator('[part="group"]').all()) {
		const field = await group.getByRole('textbox').boundingBox();
		const remove = await group.getByRole('button').boundingBox();
		expect(field.width).toBeGreaterThanOrEqual(120);
		expect(remove.y).toBeGreaterThanOrEqual(field.y + field.height);
	}
});

test('an early stylesheet failure is reported after a delayed CDN import without enhancing the fallback fields', async ({
	page,
}) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	let releaseImport;
	const importReady = new Promise((resolve) => {
		releaseImport = resolve;
	});
	let stylesheetFailed;
	const failureReady = new Promise((resolve) => {
		stylesheetFailed = resolve;
	});
	await page.route('https://esm.sh/**', async (route) => {
		await importReady;
		await route.fulfill({ contentType: 'text/javascript', body: source });
	});
	await page.route('**/demo/demo-shell.css', (route) => route.abort());
	await page.exposeFunction('stylesheetFailed', stylesheetFailed);
	await page.addInitScript(() => {
		document.addEventListener(
			'error',
			(event) => {
				if (event.target instanceof HTMLLinkElement) {
					window.stylesheetFailed();
				}
			},
			true,
		);
	});
	const navigation = page.goto('/demo/esm.html');
	await failureReady;
	releaseImport();
	await navigation;
	await expect
		.poll(() => errors)
		.toContain(
			'Demo stylesheet could not load: http://127.0.0.1:4179/demo/demo-shell.css',
		);
	await expect(page.locator('#email-1')).toBeVisible();
	await page.locator('#email-1').fill('fallback@example.com');
	await expect(page.locator('#email-1')).toHaveValue('fallback@example.com');
	expect(
		await page.evaluate(
			() => customElements.get('form-repeatable') === undefined,
		),
	).toBe(true);
	expect(
		await page
			.locator('form-repeatable')
			.evaluate((element) => element.shadowRoot === null),
	).toBe(true);
});

test('email groups reflow within a narrow live panel on a wide viewport', async ({
	page,
}) => {
	await page.setViewportSize({ width: 768, height: 900 });
	await demo(page, 'esm.html');
	const host = page.locator('form-repeatable');
	await host
		.getByRole('button', { name: 'Add Another', exact: true })
		.click();
	for (const size of ['40', '80']) {
		await host.getByRole('textbox').evaluateAll((fields, size) => {
			for (const field of fields) field.setAttribute('size', size);
		}, size);
		await expect
			.poll(
				() =>
					host.evaluate((element) => {
						const panel = element
							.closest('.demo')
							.getBoundingClientRect();
						return Array.from(
							element.shadowRoot.querySelectorAll(
								'[part="group"]',
							),
							(group) => {
								const field = group
									.querySelector('input')
									.getBoundingClientRect();
								const remove = group
									.querySelector('button')
									.getBoundingClientRect();
								return {
									usableWidth: field.width >= 120,
									fieldWithinPanel:
										field.right <= panel.right,
									removeBelowField:
										remove.top >= field.bottom,
									removeWithinPanel:
										remove.right <= panel.right,
								};
							},
						);
					}),
				{ message: `Both email groups reflow at size=${size}` },
			)
			.toEqual([
				{
					usableWidth: true,
					fieldWithinPanel: true,
					removeBelowField: true,
					removeWithinPanel: true,
				},
				{
					usableWidth: true,
					fieldWithinPanel: true,
					removeBelowField: true,
					removeWithinPanel: true,
				},
			]);
	}
});

for (const name of ['index.html', 'esm.html', 'unpkg.html']) {
	test(`${name}: code/live pairs and added groups reflow`, async ({
		page,
	}) => {
		await demo(page, name);
		for (const host of await page.locator('form-repeatable').all()) {
			const add = host.locator('[part~="add-button"]');
			if (await add.count()) await add.click();
		}
		for (const width of [1400, 1024, 768, 320]) {
			await page.setViewportSize({ width, height: 900 });
			const pairs = page.locator('.code-demo-pair');
			expect(await pairs.count()).toBeGreaterThan(0);
			for (const pair of await pairs.all()) {
				await expect
					.poll(() =>
						pair.evaluate((element) => {
							const code = element
								.querySelector(
									':scope > tabbed-interface[data-demo-tabs] > micro-lighter',
								)
								.getBoundingClientRect();
							const live = element
								.querySelector(
									':scope > tabbed-interface[data-demo-tabs] > .demo',
								)
								.getBoundingClientRect();
							return innerWidth >= 768
								? code.right <= live.x + 1
								: code.bottom <= live.y + 1;
						}),
					)
					.toBe(true);
			}

			await expect
				.poll(() =>
					page.evaluate(
						() =>
							document.documentElement.scrollWidth <= innerWidth,
					),
				)
				.toBe(true);
		}
	});
	for (const failure of ['no JavaScript', 'module failure']) {
		test(`${name}: ${failure} retains labeled native fields and authored values`, async ({
			browser,
		}) => {
			const context = await browser.newContext({
				javaScriptEnabled: failure !== 'no JavaScript',
				colorScheme: 'dark',
				viewport: { width: 320, height: 900 },
			});
			await context.route(
				'https://cdn.jsdelivr.net/npm/microlighter@2.2.0/dist/**',
				(route) => route.abort(),
			);
			const page = await context.newPage();
			try {
				if (failure === 'module failure')
					await page.route(
						/define\.js|form-repeatable\.js|https:\/\/esm\.sh\/|https:\/\/unpkg\.com\//,
						(route) => route.abort(),
					);
				await page.goto(`/demo/${name}`);
				const fields = page
					.locator('form-repeatable input')
					.filter({ visible: true });
				expect(await fields.count()).toBeGreaterThan(0);
				await expect(fields.first()).toHaveAccessibleName(/Stop|Email/);
				await fields.first().fill('Fallback value');
				await expect(fields.first()).toHaveValue('Fallback value');
				if (name === 'index.html') {
					await expect(page.locator('#phone-1')).toHaveValue(
						'555-0100',
					);
					await expect(
						page.locator('#template-form input'),
					).toHaveCount(0);
				}
				expect(
					await page.evaluate(
						() =>
							document.documentElement.scrollWidth <= innerWidth,
					),
				).toBe(true);
			} finally {
				await context.close();
			}
		});
	}
}

test.describe('demo header spacing', () => {
	test.use({ javaScriptEnabled: false });

	for (const file of ['index.html', 'esm.html', 'unpkg.html']) {
		test(`${file}: content clears the header border without JavaScript`, async ({
			page,
		}) => {
			await page.goto(`/demo/${file}`);
			for (const width of [320, 1400]) {
				await page.setViewportSize({ width, height: 900 });
				const gap = await page.locator('main').evaluate((main) => {
					const header = document.querySelector('body > header');
					const walker = document.createTreeWalker(
						main,
						NodeFilter.SHOW_TEXT,
					);
					let text;
					while ((text = walker.nextNode())) {
						if (!text.textContent.trim()) continue;
						const range = document.createRange();
						range.selectNodeContents(text);
						const rect = range.getBoundingClientRect();
						if (rect.width && rect.height)
							return (
								rect.top - header.getBoundingClientRect().bottom
							);
					}
					throw new Error('Demo has no visible main content.');
				});
				expect(gap, `${file} at ${width}px`).toBeGreaterThanOrEqual(32);
			}
		});
	}
});
