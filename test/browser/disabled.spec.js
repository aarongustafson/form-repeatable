import { test, expect } from '@playwright/test';

for (const initiallyDisabled of [false, true]) {
	test(`native fieldsets preserve individual disabled flags and submission after ${initiallyDisabled ? 'disabled initialization' : 'a disabled render'}`, async ({
		page,
	}) => {
		await page.route('**/test/disabled', (route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html lang="en"><title>Disabled repeatable groups</title>
				<script type="module" src="/define.js"></script>
				<form><fieldset ${initiallyDisabled ? 'disabled' : ''}><legend>Entries</legend><form-repeatable>
					<div>
						<label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]" value="First">
						<label for="locked">Locked entry</label><input id="locked" name="locked" value="Keep" disabled>
						<select aria-label="Locked choice" disabled><option>Keep</option></select>
						<textarea aria-label="Locked note" disabled>Keep</textarea>
						<button type="button" disabled>Keep</button>
					</div>
					<div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]" value="Second"></div>
				</form-repeatable></fieldset></form></html>`,
			}),
		);
		await page.goto('/test/disabled');
		await expect(page.locator('form-repeatable button.add')).toBeVisible();
		if (initiallyDisabled) {
			await expect(
				page.locator('form-repeatable button.add'),
			).toBeDisabled();
		}
		const result = await page.evaluate(() => {
			const host = document.querySelector('form-repeatable');
			const fieldset = document.querySelector('fieldset');
			const form = document.querySelector('form');
			const root = host.shadowRoot;
			const authored = [
				...root.querySelectorAll(
					'input, select, textarea, .content button',
				),
			];
			const flags = () => authored.map((control) => control.disabled);
			const restored = [];
			const disabled = [];
			for (let cycle = 0; cycle < 2; cycle++) {
				fieldset.disabled = true;
				host.max = 4 + cycle;
				disabled.push({
					all: [
						...root.querySelectorAll(
							'input, select, textarea, button',
						),
					].every((control) => control.disabled),
					values: [...new FormData(form)],
				});
				fieldset.disabled = false;
				restored.push({
					flags: flags(),
					values: new FormData(form).getAll('entries[]'),
					locked: new FormData(form).has('locked'),
					buttons: [
						...root.querySelectorAll('[part~="button"]'),
					].every((button) => !button.disabled),
				});
			}
			return { disabled, restored, count: host.groupCount };
		});
		expect(result.disabled).toEqual([
			{ all: true, values: [] },
			{ all: true, values: [] },
		]);
		expect(result.restored).toEqual([
			{
				flags: [false, true, true, true, true, false],
				values: ['First', 'Second'],
				locked: false,
				buttons: true,
			},
			{
				flags: [false, true, true, true, true, false],
				values: ['First', 'Second'],
				locked: false,
				buttons: true,
			},
		]);
		expect(result.count).toBe(2);
	});
}
