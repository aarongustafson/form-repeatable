import { test, expect } from '@playwright/test';

test('moving an enhanced component preserves groups and resynchronizes its new form without stealing focus', async ({
	page,
}) => {
	await page.route('**/test/reconnect', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Reconnect repeatable groups</title>
			<script type="module" src="/define.js"></script>
			<button id="outside">Continue editing</button>
			<form id="first"><form-repeatable>
				<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]" value="First"><reconnect-probe></reconnect-probe></div>
				<div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]" value="Second"></div>
			</form-repeatable></form><form id="second"></form></html>`,
		}),
	);
	await page.goto('/test/reconnect');
	await expect(page.locator('form-repeatable button.add')).toBeVisible();
	const result = await page.evaluate(() => {
		let connected = 0;
		let disconnected = 0;
		customElements.define(
			'reconnect-probe',
			class extends HTMLElement {
				connectedCallback() {
					connected++;
				}
				disconnectedCallback() {
					disconnected++;
				}
			},
		);
		const host = document.querySelector('form-repeatable');
		const root = host.shadowRoot;
		const input = root.querySelector('input');
		const groups = [...root.querySelectorAll('[part="group"]')];
		const add = root.querySelector('button.add');
		const first = document.querySelector('#first');
		const second = document.querySelector('#second');
		const outside = document.querySelector('#outside');
		let added = 0;
		host.addEventListener('form-repeatable:added', () => {
			added++;
		});
		input.focus();
		host.remove();
		input.value = 'Edited while detached';
		outside.focus();
		second.append(host);
		const moved = {
			count: host.groupCount,
			sameGroups: groups.every(
				(group, index) =>
					root.querySelectorAll('[part="group"]')[index] === group,
			),
			sameAdd: root.querySelector('button.add') === add,
			added,
			connected,
			disconnected,
			focusPreserved: document.activeElement === outside,
			oldForm: new FormData(first).getAll('entries[]'),
			newForm: new FormData(second).getAll('entries[]'),
		};
		add.click();
		return {
			moved,
			afterClick: {
				count: host.groupCount,
				added,
				values: new FormData(second).getAll('entries[]'),
			},
		};
	});
	expect(result).toEqual({
		moved: {
			count: 2,
			sameGroups: true,
			sameAdd: true,
			added: 0,
			connected: 2,
			disconnected: 1,
			focusPreserved: true,
			oldForm: [],
			newForm: ['Edited while detached', 'Second'],
		},
		afterClick: {
			count: 3,
			added: 1,
			values: ['Edited while detached', 'Second', 'First'],
		},
	});
});
