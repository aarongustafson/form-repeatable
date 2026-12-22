import { test, expect } from '@playwright/test';
import { serveDemo } from './demo-fixture.js';

for (const [pageName, example, control] of [
	['index', 'group-commands', '#add-contact'],
	['shared-labels', 'shared-labels', '#apply-shared-labels'],
]) {
	test(`${example}: unavailable registration keeps API actions disabled`, async ({
		page,
	}) => {
		await serveDemo(page);
		await page.route('http://code-demo.test/define.js', (route) =>
			route.abort(),
		);
		await page.goto(`http://code-demo.test/demo/${pageName}.html`);
		const disabled = await page.evaluate(
			async ({ name, selector }) => {
				const { mount } = await import(`/examples/${name}/behavior.js`);
				const root = document.querySelector(selector).closest('.demo');
				const dispose = mount(root);
				const result = root.querySelector(selector).disabled;
				dispose();
				return result;
			},
			{ name: example, selector: control },
		);
		expect(disabled).toBe(true);
		const field = page
			.locator('.demo')
			.filter({
				has: page.locator(control),
			})
			.getByRole('textbox')
			.first();
		await field.fill('Camille');
		await expect(field).toHaveValue('Camille');
	});
}

test('shared French wording preserves edits, supports overrides, and recovers after rejected configuration', async ({
	page,
}) => {
	await serveDemo(page, { tabs: true });
	await page.goto('http://code-demo.test/demo/shared-labels.html');
	await page.getByRole('tab', { name: 'Live example', exact: true }).click();
	const first = page.locator('#shared-contacts');
	const second = page.locator('#shared-guests');
	await first
		.getByRole('button', { name: 'Ajouter une entrée', exact: true })
		.click();
	await expect(
		first.getByRole('button', { name: 'Contact 1 : Retirer', exact: true }),
	).toBeVisible();
	await expect(
		first.getByRole('button', { name: 'Ajouter une entrée', exact: true }),
	).toBeVisible();
	await expect(
		second.getByRole('button', {
			name: 'Ajouter une invitée',
			exact: true,
		}),
	).toBeVisible();
	await first.getByLabel('Contact 1', { exact: true }).fill('Camille');
	await page.getByLabel('Style des libellés').selectOption('short');
	await page.getByRole('button', { name: 'Appliquer les libellés' }).click();
	await expect(
		first.getByRole('button', { name: 'Ajouter', exact: true }),
	).toBeVisible();
	await expect(
		second.getByRole('button', {
			name: 'Ajouter une invitée',
			exact: true,
		}),
	).toBeVisible();
	await page.getByLabel('Style des libellés').selectOption('invalid');
	await page.getByRole('button', { name: 'Appliquer les libellés' }).click();
	await expect(page.locator('#shared-label-feedback')).toHaveText(
		'Configuration invalide : les libellés précédents sont conservés.',
	);
	await expect(
		first.getByRole('button', { name: 'Ajouter', exact: true }),
	).toBeVisible();
	await page.getByLabel('Style des libellés').selectOption('full');
	await page.getByRole('button', { name: 'Appliquer les libellés' }).click();
	await expect(
		first.getByRole('button', { name: 'Ajouter une entrée', exact: true }),
	).toBeVisible();
	await expect(first.getByLabel('Contact 1', { exact: true })).toHaveValue(
		'Camille',
	);
	await page
		.getByRole('button', { name: 'Use tabs for examples', exact: true })
		.click();
	await expect(first.getByLabel('Contact 1', { exact: true })).toHaveValue(
		'Camille',
	);
});

test('application commands report limits and keep focus usable after the remembered group is removed', async ({
	page,
}) => {
	await serveDemo(page);
	await page.goto('http://code-demo.test/demo/index.html');
	const example = page.locator('#group-commands');
	const add = example.getByRole('button', {
		name: 'Add a contact through the API',
		exact: true,
	});
	const remove = example.getByRole('button', {
		name: 'Remove the last API-added contact',
		exact: true,
	});
	await add.click();
	await add.click();
	await add.click();
	await expect(example.getByRole('status')).toHaveText(
		'No contact was added. The component is unavailable or at its limit.',
	);
	await remove.focus();
	await page.keyboard.press('Enter');
	await expect(example.getByRole('status')).toHaveText(
		'Contact removed. Groups: 2.',
	);
	await expect(add).toBeFocused();
	await expect(remove).toBeDisabled();
});
