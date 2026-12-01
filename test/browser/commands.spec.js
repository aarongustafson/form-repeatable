import { test, expect } from '@playwright/test';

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
