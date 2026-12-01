import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

for (const templateOnly of [false, true]) {
	it(`preserves ${templateOnly ? 'template-created' : 'authored'} groups and listener ownership across reconnects`, () => {
		const host = document.createElement('form-repeatable');
		host.innerHTML = templateOnly
			? '<template><div><label for="entry-{n}">Entry {n}</label><input id="entry-{n}" name="entries[]"></div></template>'
			: '<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]"></div><div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]"></div>';
		const added = vi.fn();
		host.addEventListener('form-repeatable:added', added);
		document.body.append(host);
		const records = [...host._groups];
		const controls = [...host.shadowRoot.querySelectorAll('button')];
		const input = host.shadowRoot.querySelector('input');
		const count = host.groupCount;
		added.mockClear();
		const update = vi.spyOn(host, '_updateFormValue');
		const error = vi.spyOn(console, 'error');
		for (let cycle = 0; cycle < 3; cycle++) {
			host.remove();
			update.mockClear();
			input.value = `Detached edit ${cycle}`;
			input.dispatchEvent(new Event('input', { bubbles: true }));
			expect(update).not.toHaveBeenCalled();
			host.addLabel = `Create ${cycle}`;
			document.body.append(host);
			expect(host.groupCount).toBe(count);
			expect(host._groups).toEqual(records);
			expect([...host.shadowRoot.querySelectorAll('button')]).toEqual(
				controls,
			);
			expect(input.value).toBe(`Detached edit ${cycle}`);
			expect(update).toHaveBeenCalledTimes(1);
			update.mockClear();
			input.dispatchEvent(new Event('input', { bubbles: true }));
			expect(update).toHaveBeenCalledTimes(1);
		}
		expect(error).not.toHaveBeenCalled();
		expect(added).not.toHaveBeenCalled();
		controls.find((button) => button.classList.contains('add')).click();
		expect(host.groupCount).toBe(count + 1);
		expect(added).toHaveBeenCalledTimes(1);
		expect(added.mock.calls[0][0].detail.group.id).toBe(count + 1);
	});
}

it('can initialize on reconnection after missing initial content is supplied', () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => {});
	const host = document.createElement('form-repeatable');
	document.body.append(host);
	expect(error).toHaveBeenCalledTimes(1);
	host.remove();
	host.innerHTML =
		'<div><label>Entry 1<input name="entries[]"></label></div>';
	document.body.append(host);
	expect(host.groupCount).toBe(1);
	expect(host.shadowRoot.querySelector('input')).not.toBeNull();
	expect(error).toHaveBeenCalledTimes(1);
});
