import { test, expect } from '@playwright/test';

test('renumbering retains label associations when equivalent attribute nodes are replaced', async ({
	page,
}) => {
	await page.route('**/test/attribute-numbering', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Attribute numbering</title>
				<script type="module" src="/define.js"></script>
				<form-repeatable><div>
					<label for="entry-1">Entry 1</label>
					<input id="entry-1" name="entries[1]">
				</div></form-repeatable></html>`,
		}),
	);
	await page.goto('/test/attribute-numbering');
	const host = page.locator('form-repeatable');
	await expect(
		host.getByRole('button', { name: 'Add Another' }),
	).toBeVisible();
	await host.evaluate((element) => {
		element.addGroup();
		element.addGroup();
		for (const node of element.shadowRoot.querySelectorAll(
			'input, label',
		)) {
			for (const attribute of Array.from(node.attributes)) {
				node.setAttributeNode(attribute.cloneNode());
			}
		}
		element.removeGroup(1);
	});
	await expect(
		host.getByRole('textbox', { name: 'Entry 1', exact: true }),
	).toHaveAttribute('id', 'entry-1');
	await expect(
		host.getByRole('textbox', { name: 'Entry 2', exact: true }),
	).toHaveAttribute('id', 'entry-2');
	await expect(host.locator('input')).toHaveCount(2);
	await expect(host.locator('input').nth(0)).toHaveAttribute(
		'name',
		'entries[1]',
	);
	await expect(host.locator('input').nth(1)).toHaveAttribute(
		'name',
		'entries[2]',
	);
});

test('renumbered in-group references preserve native popover controls and related ID associations', async ({
	page,
}) => {
	await page.route('**/test/target-references', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Target references</title>
				<script type="module" src="/define.js"></script>
				<p id="external-9">External reference</p>
				<form-repeatable><div itemscope itemref="details-1 external-9">
					<label for="entry-1">Entry 1</label>
					<input id="entry-1" name="entries[]" aria-flowto="details-1">
					<button type="button" popovertarget="details-1">Open details</button>
					<button type="button" commandfor="details-1" command="show-popover">Command</button>
					<div id="details-1" popover><p itemprop="description">Details</p></div>
				</div></form-repeatable></html>`,
		}),
	);
	await page.goto('/test/target-references');
	const host = page.locator('form-repeatable');
	await expect(
		host.getByRole('button', { name: 'Add Another', exact: true }),
	).toBeVisible();
	await host.evaluate((element) => element.addGroup());
	const group = host.locator('[part="group"][data-group-id="2"]');
	for (const number of [2, 1]) {
		await expect(group.locator('input')).toHaveAttribute(
			'aria-flowto',
			`details-${number}`,
		);
		await expect(group.locator('[itemscope]')).toHaveAttribute(
			'itemref',
			`details-${number} external-9`,
		);
		await expect(
			group.getByRole('button', { name: 'Command', exact: true }),
		).toHaveAttribute('commandfor', `details-${number}`);
		const open = group.getByRole('button', {
			name: 'Open details',
			exact: true,
		});
		await expect(open).toHaveAttribute(
			'popovertarget',
			`details-${number}`,
		);
		await open.click();
		const panel = group.locator(`[id="details-${number}"]`);
		await expect(panel).toBeVisible();
		await panel.evaluate((element) => element.hidePopover());
		if (number === 2)
			await host.evaluate((element) => element.removeGroup(1));
	}
});

for (const explicit of [true, false]) {
	test(`${explicit ? 'explicit' : 'inferred'} full group numbers preserve identifiers, native references and unrelated defaults past ten groups`, async ({
		page,
	}) => {
		const group = (number) => {
			const text = String(number);
			return `<div class="layout-2026" data-url="/v2/2026">
			<label for="entry-${number}"><strong>Entry ${text.slice(0, -1)}</strong><em>${text.slice(-1)}</em></label>
			<input id="entry-${number}" name="entries[${number}]" value="555-0100"
				aria-describedby="explicit-{n} hint-${number} external-9">
			<p id="hint-${number}">Guidance for 2026</p>
			<p id="explicit-{n}">Additional guidance</p>
		</div>`;
		};
		await page.route('**/test/numbering', (route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html lang="en"><title>Group numbers</title>
					<script type="module" src="/define.js"></script>
					<p id="external-9">Shared guidance</p>
					<form><form-repeatable>${
						explicit
							? `<template>${group('{n}')}</template>`
							: Array.from({ length: 12 }, (_, index) =>
									group(index + 1),
								).join('')
					}</form-repeatable></form></html>`,
			}),
		);
		await page.goto('/test/numbering');
		const host = page.locator('form-repeatable');
		await expect(
			host.getByRole('button', { name: 'Add Another', exact: true }),
		).toBeVisible();
		const result = await host.evaluate((element) => {
			while (element.groupCount < 12) element.addGroup();
			const groups = Array.from(
				element.shadowRoot.querySelectorAll('[part="group"]'),
			);
			const last = groups.at(-1).querySelector('.content > div');
			const input = last.querySelector('input');
			const label = input.labels[0];
			const strong = label.querySelector('strong');
			const em = label.querySelector('em');
			const snapshot = [];
			element.addEventListener('form-repeatable:removed', (event) => {
				snapshot.push({
					id: event.detail.group.id,
					index: event.detail.group.index,
					count: event.detail.groupCount,
				});
			});
			input.value = 'Edited 2026';
			input.dispatchEvent(new Event('input', { bubbles: true }));
			input.focus();
			element.removeGroup(2);
			element.removeGroup(10);
			const preserved =
				last.querySelector('input') === input &&
				input.labels[0] === label &&
				label.querySelector('strong') === strong &&
				label.querySelector('em') === em &&
				element.shadowRoot.activeElement === input;
			const lastBeforeAdd = {
				id: Number(last.closest('[part="group"]').dataset.groupId),
				field: input.id,
				name: input.name,
			};
			const added = element.addGroup();
			const fields = Array.from(
				element.shadowRoot.querySelectorAll('input'),
			);
			return {
				preserved,
				lastBeforeAdd,
				snapshot,
				added: { id: added.id, index: added.index },
				ids: fields.map((field) => field.id),
				names: fields.map((field) => field.name),
				labelsMatch: fields.every(
					(field, index) =>
						field.labels.length === 1 &&
						field.labels[0].htmlFor === field.id &&
						field.labels[0].textContent === `Entry ${index + 1}`,
				),
				referencesMatch: fields.every(
					(field, index) =>
						field.getAttribute('aria-describedby') ===
							`explicit-${index + 1} hint-${index + 1} external-9` &&
						field.closest('.content').querySelector('p').id ===
							`hint-${index + 1}` &&
						field.closest('.content').querySelectorAll('p')[1]
							.id === `explicit-${index + 1}`,
				),
				unchanged: fields.every(
					(field) =>
						field.defaultValue === '555-0100' &&
						field
							.closest('.layout-2026')
							.getAttribute('data-url') === '/v2/2026' &&
						field.closest('.content').querySelector('p')
							.textContent === 'Guidance for 2026',
				),
				values: Array.from(
					new FormData(element.closest('form')).entries(),
				),
			};
		});
		const names = Array.from(
			{ length: 11 },
			(_, index) => `entries[${index + 1}]`,
		);
		expect(result).toEqual({
			preserved: true,
			lastBeforeAdd: { id: 12, field: 'entry-10', name: 'entries[10]' },
			snapshot: [
				{ id: 2, index: 1, count: 11 },
				{ id: 10, index: 8, count: 10 },
			],
			added: { id: 13, index: 10 },
			ids: Array.from({ length: 11 }, (_, index) => `entry-${index + 1}`),
			names,
			labelsMatch: true,
			referencesMatch: true,
			unchanged: true,
			values: names.map((name, index) => [
				name,
				index === 9 ? 'Edited 2026' : '555-0100',
			]),
		});
		await expect(
			host.getByRole('textbox', { name: 'Entry 10', exact: true }),
		).toHaveValue('Edited 2026');
		const authored = await host.evaluate((element) => {
			const groups =
				element.shadowRoot.querySelectorAll('[part="group"]');
			const field = groups[groups.length - 1].querySelector('input');
			const label = field.labels[0];
			const owner = label.querySelector('em').textContent.trim()
				? label.querySelector('em')
				: label.querySelector('strong');
			const text = owner.firstChild;
			field.getAttributeNode('name').value = 'authored[2026]';
			text.data = 'Authored 2026';
			const authoredLabel = label.textContent;
			field.value = 'Retained edit 2026';
			field.dispatchEvent(new Event('input', { bubbles: true }));
			element.removeGroup(1);
			return {
				id: field.id,
				name: field.name,
				labelStable: field.labels[0].textContent === authoredLabel,
				text: text.data,
				sameText: label.contains(owner) && owner.firstChild === text,
				value: new FormData(element.closest('form')).get(
					'authored[2026]',
				),
			};
		});
		expect(authored).toEqual({
			id: 'entry-10',
			name: 'authored[2026]',
			labelStable: true,
			text: 'Authored 2026',
			sameText: true,
			value: 'Retained edit 2026',
		});
	});
}

for (const explicit of [true, false]) {
	test(`${explicit ? 'template' : 'authored'} implicit labels preserve fields, markup, names and native data through addition and removal`, async ({
		page,
	}) => {
		const group = `<fieldset>
			<legend><em>Entry ${explicit ? '{n}' : '1'}</em></legend>
			<label><strong>Name ${explicit ? '{n}' : '1'}</strong><input name="entries[]" value="Default"></label>
			<label>Notes <textarea name="notes[]">Authored notes</textarea></label>
		</fieldset>`;
		await page.route('**/test/nested-labels', (route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html lang="en"><title>Nested labels</title>
					<script type="module" src="/define.js"></script>
					<form><form-repeatable>${explicit ? `<template>${group}</template>` : group}</form-repeatable></form></html>`,
			}),
		);
		await page.goto('/test/nested-labels');
		const host = page.locator('form-repeatable');
		await expect(
			host.getByRole('textbox', { name: 'Name 1', exact: true }),
		).toBeVisible();
		const result = await host.evaluate((element) => {
			const first = element.shadowRoot.querySelector('input');
			first.value = 'First edit';
			first.dispatchEvent(new Event('input', { bubbles: true }));
			const added = element.addGroup();
			const input = added.element.querySelector('input');
			const label = input.closest('label');
			const strong = label.querySelector('strong');
			const legend = added.element.querySelector('legend em');
			const defaultValue = input.defaultValue;
			input.value = 'Second edit';
			input.dispatchEvent(new Event('input', { bubbles: true }));
			input.focus();
			element.removeGroup(1);
			return {
				preserved:
					added.element.querySelector('input') === input &&
					label.querySelector('strong') === strong &&
					added.element.querySelector('legend em') === legend,
				associated:
					input.labels.length === 1 && input.labels[0] === label,
				focused: element.shadowRoot.activeElement === input,
				label: strong.textContent,
				legend: legend.textContent,
				defaultValue,
				notes: added.element.querySelector('textarea').defaultValue,
				values: new FormData(element.closest('form')).getAll(
					'entries[]',
				),
			};
		});
		expect(result).toEqual({
			preserved: true,
			associated: true,
			focused: true,
			label: 'Name 1',
			legend: 'Entry 1',
			defaultValue: 'Default',
			notes: 'Authored notes',
			values: ['Second edit'],
		});
		await expect(
			host.getByRole('textbox', { name: 'Name 1', exact: true }),
		).toHaveValue('Second edit');
		await page.keyboard.press('Tab');
		await expect(
			host.getByRole('textbox', { name: 'Notes', exact: true }),
		).toBeFocused();
	});
}

async function mount(page) {
	await page.route('**/test/commands', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Repeatable commands</title>
				<script type="module" src="/define.js"></script>
				<form><fieldset><legend>Entries</legend><form-repeatable max="3">
					<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]" value="First"></div>
					<div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]" value="Second"></div>
				</form-repeatable></fieldset></form></html>`,
		}),
	);
	await page.goto('/test/commands');
	await expect(page.locator('form-repeatable button.add')).toBeVisible();
}

test('raw max updates use complete decimal limits without changing existing fields or form data', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(() => {
		const host = document.querySelector('form-repeatable');
		const root = host.shadowRoot;
		const input = root.querySelector('input');
		input.value = 'Edited';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.focus();
		host.setAttribute('max', '3extra');
		host.addGroup();
		const partialIgnored =
			root.querySelector('button.add') !== null &&
			host.addGroup() !== null &&
			host.groupCount === 4;
		host.setAttribute('max', '004');
		const decimalEnforced =
			root.querySelector('button.add') === null &&
			host.addGroup() === null;
		host.setAttribute('max', '3.5');
		const fractionIgnored =
			root.querySelector('button.add') !== null &&
			host.addGroup() !== null &&
			host.groupCount === 5;
		host.min = 5;
		host.setAttribute('max', '005');
		const equalMinIgnored =
			host.addGroup() !== null && host.groupCount === 6;
		host.min = 1;
		host.setAttribute('max', '006');
		const updatedMinEnforced =
			root.querySelector('button.add') === null &&
			host.addGroup() === null;
		host.removeAttribute('max');
		const absentUnlimited =
			host.addGroup() !== null && host.groupCount === 7;
		return {
			partialIgnored,
			decimalEnforced,
			fractionIgnored,
			equalMinIgnored,
			updatedMinEnforced,
			absentUnlimited,
			preserved:
				root.querySelector('input') === input &&
				root.activeElement === input,
			values: new FormData(host.closest('form')).getAll('entries[]'),
		};
	});
	expect(result).toEqual({
		partialIgnored: true,
		decimalEnforced: true,
		fractionIgnored: true,
		equalMinIgnored: true,
		updatedMinEnforced: true,
		absentUnlimited: true,
		preserved: true,
		values: [
			'Edited',
			'Second',
			'First',
			'First',
			'First',
			'First',
			'First',
		],
	});
});

test('commands preserve input focus and data and recover focus after removing the focused group', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(() => {
		const host = document.querySelector('form-repeatable');
		const root = host.shadowRoot;
		const input = root.querySelector('input');
		const events = [];
		host.addEventListener('form-repeatable:added', (event) => {
			events.push({
				count: event.detail.groupCount,
				values: new FormData(host.closest('form')).getAll('entries[]'),
				bubbles: event.bubbles,
				composed: event.composed,
				cancelable: event.cancelable,
			});
		});
		input.value = 'Edited';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.focus();
		input.setSelectionRange(1, 3);
		const added = host.addGroup();
		const preserved =
			root.activeElement === input &&
			input.value === 'Edited' &&
			input.selectionStart === 1 &&
			input.selectionEnd === 3;
		added.element.querySelector('input').focus();
		const removed = host.removeGroup(added.id);
		return {
			preserved,
			removed,
			count: host.groupCount,
			focus: root.activeElement?.getAttribute('aria-label'),
			values: new FormData(host.closest('form')).getAll('entries[]'),
			events,
		};
	});
	expect(result).toEqual({
		preserved: true,
		removed: true,
		count: 2,
		focus: 'Remove Entry 2',
		values: ['Edited', 'Second'],
		events: [
			{
				count: 3,
				values: ['Edited', 'Second', 'First'],
				bubbles: true,
				composed: true,
				cancelable: false,
			},
		],
	});
});

test('native disabled fieldsets block commands and re-enabling restores them', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(() => {
		const host = document.querySelector('form-repeatable');
		const fieldset = document.querySelector('fieldset');
		fieldset.disabled = true;
		const blocked = host.addGroup() === null && !host.removeGroup(2);
		const initiallyDisabled = document.createElement('form-repeatable');
		initiallyDisabled.innerHTML =
			'<template><div><label>Entry<input></label></div></template>';
		fieldset.append(initiallyDisabled);
		const initializedWhileDisabled =
			initiallyDisabled.groupCount === 1 &&
			initiallyDisabled.addGroup() === null;
		initiallyDisabled.remove();
		fieldset.disabled = false;
		const added = host.addGroup();
		return {
			blocked,
			initializedWhileDisabled,
			id: added?.id,
			removed: host.removeGroup(added.id),
			count: host.groupCount,
			disabled: host.shadowRoot.querySelector('input').disabled,
		};
	});
	expect(result).toEqual({
		blocked: true,
		initializedWhileDisabled: true,
		id: 3,
		removed: true,
		count: 2,
		disabled: false,
	});
});

for (const action of ['add', 'remove']) {
	test(`authored ${action} submit buttons retain native pointer and keyboard behavior`, async ({
		page,
	}) => {
		await mount(page);
		const host = page.locator('form-repeatable');
		await host.getByRole('textbox').first().fill('Edited');
		await page.evaluate((action) => {
			const host = document.querySelector('form-repeatable');
			const root = host.shadowRoot;
			const form = document.createElement('form');
			form.innerHTML = `<button type="submit" class="${action}" data-group-id="1" part="button add-button remove-button"><span>Save entry</span></button>`;
			root.querySelector('[part="content"]').firstElementChild.append(
				form,
			);
			window.actionState = {
				clicks: 0,
				submits: 0,
				events: 0,
				input: root.querySelector('input'),
				controls: [...root.querySelectorAll('button')],
			};
			form.firstElementChild.addEventListener(
				'click',
				() => window.actionState.clicks++,
			);
			form.addEventListener('submit', (event) => {
				event.preventDefault();
				window.actionState.submits++;
			});
			host.addEventListener(
				'form-repeatable:added',
				() => window.actionState.events++,
			);
			host.addEventListener(
				'form-repeatable:removed',
				() => window.actionState.events++,
			);
		}, action);
		const authored = host.getByRole('button', {
			name: 'Save entry',
			exact: true,
		});
		await authored.locator('span').click();
		expect(await host.locator('[part="group"]').count()).toBe(2);
		await authored.focus();
		await page.keyboard.press('Enter');
		const unchanged = await page.evaluate(() => {
			const host = document.querySelector('form-repeatable');
			const root = host.shadowRoot;
			const state = window.actionState;
			return {
				clicks: state.clicks,
				submits: state.submits,
				events: state.events,
				count: host.groupCount,
				input: root.querySelector('input') === state.input,
				controls: state.controls.every(
					(button, index) =>
						root.querySelectorAll('button')[index] === button,
				),
				values: new FormData(host.closest('form')).getAll('entries[]'),
			};
		});
		expect(unchanged).toEqual({
			clicks: 2,
			submits: 2,
			events: 0,
			count: 2,
			input: true,
			controls: true,
			values: ['Edited', 'Second'],
		});
		await host
			.getByRole('button', { name: 'Add Another', exact: true })
			.click();
		expect(await host.locator('[part="group"]').count()).toBe(3);
		await host
			.getByRole('button', { name: 'Remove Entry 3', exact: true })
			.click();
		const afterCommands = await page.evaluate(() => {
			const host = document.querySelector('form-repeatable');
			return {
				count: host.groupCount,
				events: window.actionState.events,
				values: new FormData(host.closest('form')).getAll('entries[]'),
				focus: host.shadowRoot.activeElement?.getAttribute(
					'aria-label',
				),
			};
		});
		expect(afterCommands).toEqual({
			count: 2,
			events: 2,
			values: ['Edited', 'Second'],
			focus: 'Remove Entry 2',
		});
	});
}

for (const action of ['remove', 'add']) {
	test(`focus recovery ignores authored ${action} buttons with matching action classes`, async ({
		page,
	}) => {
		await mount(page);
		const result = await page.evaluate((action) => {
			const host = document.querySelector('form-repeatable');
			host.addGroup();
			const root = host.shadowRoot;
			const authored = document.createElement('button');
			authored.type = 'button';
			authored.className = action;
			authored.textContent = 'Clear entry';
			root.querySelectorAll('[part="content"]')[
				action === 'add' ? 1 : 0
			].firstElementChild.append(authored);
			root.querySelectorAll('input')[1].focus();
			if (action === 'add') authored.focus();
			host.removeGroup(2);
			return root.activeElement?.dataset.groupId;
		}, action);
		expect(result).toBe('3');
	});
}
