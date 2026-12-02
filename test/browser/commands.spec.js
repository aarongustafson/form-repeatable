import { test, expect } from '@playwright/test';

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
