import { test, expect } from '@playwright/test';

async function mount(page) {
	await page.route('**/test/labels', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Repeatable labels</title>
				<script type="module" src="/define.js"></script>
				<form><form-repeatable>
					<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]" value="First"><label-probe></label-probe></div>
					<div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]" value="Second"></div>
				</form-repeatable></form></html>`,
		}),
	);
	await page.goto('/test/labels');
	await expect(page.locator('form-repeatable button.add')).toBeVisible();
}

test('live wording preserves native focus, selection, form data, and descendant lifecycle', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(() => {
		let disconnected = 0;
		customElements.define(
			'label-probe',
			class extends HTMLElement {
				disconnectedCallback() {
					disconnected++;
				}
			},
		);
		const host = document.querySelector('form-repeatable');
		const root = host.shadowRoot;
		const input = root.querySelector('input');
		const add = root.querySelector('button.add');
		const remove = root.querySelector('button.remove');
		input.value = 'Edited entry';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.focus();
		input.setSelectionRange(2, 6);
		host.addLabel = 'Add entry';
		host.removeLabel = 'Delete';
		const inputPreserved =
			root.activeElement === input &&
			input.selectionStart === 2 &&
			input.selectionEnd === 6;
		remove.focus();
		host.removeLabel = 'Discard';
		return {
			inputPreserved,
			removeFocused: root.activeElement === remove,
			controlsPreserved:
				root.querySelector('button.add') === add &&
				root.querySelector('button.remove') === remove,
			disconnected,
			value: input.value,
			formData: new FormData(document.querySelector('form')).getAll(
				'entries[]',
			),
		};
	});

	expect(result).toEqual({
		inputPreserved: true,
		removeFocused: true,
		controlsPreserved: true,
		disconnected: 0,
		value: 'Edited entry',
		formData: ['Edited entry', 'Second'],
	});
	await expect(
		page.getByRole('button', { name: 'Discard Entry 1', exact: true }),
	).toBeFocused();
});

test('refreshLabels shares document defaults while preserving native selection and instance overrides', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(() => {
		const script = document.createElement('script');
		script.type = 'application/json';
		script.setAttribute('data-form-repeatable-config', '');
		script.textContent = JSON.stringify({
			'add-label': 'Ajouter',
			'remove-label': 'Retirer',
		});
		document.head.append(script);
		const first = document.querySelector('form-repeatable');
		const second = document.createElement('form-repeatable');
		second.addLabel = 'Add guest';
		second.innerHTML =
			'<div><label>Guest 1<input name="guests[]"></label></div>';
		document.body.append(second);
		const input = first.shadowRoot.querySelector('input');
		const add = first.shadowRoot.querySelector('button.add');
		input.value = 'Edited';
		input.focus();
		input.setSelectionRange(1, 4);
		const success = first.refreshLabels();
		script.textContent = JSON.stringify({
			'add-label': 'Encore',
			'remove-label': 'Supprimer',
		});
		first.refreshLabels();
		second.refreshLabels();
		return {
			success,
			sameButton: first.shadowRoot.querySelector('button.add') === add,
			focused: first.shadowRoot.activeElement === input,
			selection: [input.selectionStart, input.selectionEnd],
			value: input.value,
			first: add.textContent,
			second: second.shadowRoot.querySelector('button.add').textContent,
		};
	});
	expect(result).toEqual({
		success: true,
		sameButton: true,
		focused: true,
		selection: [1, 4],
		value: 'Edited',
		first: 'Encore',
		second: 'Add guest',
	});
});

test('exposes reordered contextual names containing the visible label', async ({
	page,
}) => {
	await mount(page);
	await page.locator('form-repeatable').evaluate((host) => {
		host.removeLabel = 'Retirer';
		host.removeAriaLabel = '{group} : {label}';
	});
	await expect(
		page.getByRole('button', { name: 'Entry 1 : Retirer', exact: true }),
	).toHaveText('Retirer');
	await expect(
		page.getByRole('button', { name: 'Entry 2 : Retirer', exact: true }),
	).toHaveText('Retirer');
});
