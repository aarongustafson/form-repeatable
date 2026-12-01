import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function createHost() {
	const host = document.createElement('form-repeatable');
	host.innerHTML = `
		<div>
			<label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]" value="First">
			<input name="locked" value="Keep" disabled>
			<select disabled><option>Keep</option></select>
			<textarea disabled>Keep</textarea>
			<button type="button" disabled>Keep</button>
		</div>
		<div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]" value="Second"></div>`;
	return host;
}

for (const rerender of [false, true]) {
	it(`restores previous disabled flags ${rerender ? 'after rendering while disabled' : 'without a structural update'}`, () => {
		const host = createHost();
		document.body.append(host);
		const authored = [
			...host.shadowRoot.querySelectorAll(
				'input, select, textarea, .content button',
			),
		];
		const original = authored.map((control) => control.disabled);
		const value = vi.spyOn(host._internals, 'setFormValue');
		host.formDisabledCallback(true);
		host.formDisabledCallback(true);
		if (rerender) host.max = 4;
		expect(
			[
				...host.shadowRoot.querySelectorAll(
					'input, select, textarea, button',
				),
			].every((control) => control.disabled),
		).toBe(true);
		host.formDisabledCallback(false);
		host.formDisabledCallback(false);
		expect(authored.map((control) => control.disabled)).toEqual(original);
		expect(
			[...host.shadowRoot.querySelectorAll('[part~="button"]')].every(
				(button) => !button.disabled,
			),
		).toBe(true);
		expect(value.mock.lastCall[0].getAll('entries[]')).toEqual([
			'First',
			'Second',
		]);
		expect(value.mock.lastCall[0].has('locked')).toBe(false);
	});
}

it('disables controls initialized after the disabled callback', () => {
	const host = createHost();
	host.formDisabledCallback(true);
	document.body.append(host);
	expect(host.groupCount).toBe(2);
	expect(
		[
			...host.shadowRoot.querySelectorAll(
				'input, select, textarea, button',
			),
		].every((control) => control.disabled),
	).toBe(true);
	host.formDisabledCallback(false);
	expect(host.shadowRoot.querySelector('[name="locked"]').disabled).toBe(
		true,
	);
	expect(host.shadowRoot.querySelector('[name="entries[]"]').disabled).toBe(
		false,
	);
});
