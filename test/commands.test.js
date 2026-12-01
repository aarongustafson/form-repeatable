import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function mount() {
	const host = document.createElement('form-repeatable');
	host.max = 3;
	host.innerHTML =
		'<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]"></div>';
	document.body.append(host);
	return host;
}

it('adds and removes through the same bounded transitions as buttons', () => {
	const host = mount();
	const added = vi.fn();
	const removed = vi.fn();
	host.addEventListener('form-repeatable:added', added);
	host.addEventListener('form-repeatable:removed', removed);
	expect(host.groupCount).toBe(1);
	const second = host.addGroup();
	expect(second).toMatchObject({ id: 2, index: 1 });
	expect(host.shadowRoot.contains(second.element)).toBe(true);
	host.shadowRoot.querySelector('button.add').click();
	expect(host.groupCount).toBe(3);
	expect(host.addGroup()).toBe(null);
	expect(added).toHaveBeenCalledTimes(2);
	expect(host.removeGroup(second.id)).toBe(true);
	expect(host.removeGroup(second.id)).toBe(false);
	const last = added.mock.calls[1][0].detail.group;
	expect(host.removeGroup(last.id)).toBe(true);
	expect(host.removeGroup(1)).toBe(false);
	expect(host.groupCount).toBe(1);
	expect(removed).toHaveBeenCalledTimes(2);
});

for (const classes of ['add', 'remove', 'add remove']) {
	it(`ignores authored ${classes} buttons even with copied control metadata`, () => {
		const host = mount();
		host.addGroup();
		const button = document.createElement('button');
		button.type = 'button';
		button.className = classes;
		button.dataset.groupId = '1';
		button.setAttribute('part', 'button add-button remove-button');
		button.innerHTML = '<span>Save entry</span>';
		host._groups[0].element.append(button);
		const click = vi.fn();
		const added = vi.fn();
		const removed = vi.fn();
		const update = vi.spyOn(host, '_updateFormValue');
		button.addEventListener('click', click);
		host.addEventListener('form-repeatable:added', added);
		host.addEventListener('form-repeatable:removed', removed);
		const event = new MouseEvent('click', {
			bubbles: true,
			cancelable: true,
		});
		expect(button.firstElementChild.dispatchEvent(event)).toBe(true);
		expect(event.defaultPrevented).toBe(false);
		expect(click).toHaveBeenCalledOnce();
		expect(host.groupCount).toBe(2);
		expect(added).not.toHaveBeenCalled();
		expect(removed).not.toHaveBeenCalled();
		expect(update).not.toHaveBeenCalled();
	});
}

it('routes clicks on nested generated-button content through normal transitions', () => {
	const host = mount();
	const add = host._getControls().add;
	add.innerHTML = '<span>Add entry</span>';
	add.firstElementChild.click();
	expect(host.groupCount).toBe(2);
	const remove = host._getControls().removes[0];
	remove.innerHTML = '<span>Remove entry</span>';
	remove.firstElementChild.click();
	expect(host.groupCount).toBe(1);
	expect(host._groups[0].id).toBe(2);
});

it('blocks commands while disabled or disconnected and rejects invalid IDs explicitly', () => {
	const host = mount();
	const second = host.addGroup();
	host.formDisabledCallback(true);
	expect(host.addGroup()).toBe(null);
	expect(host.removeGroup(second.id)).toBe(false);
	host.formDisabledCallback(false);
	expect(host.removeGroup(second.id)).toBe(true);
	for (const id of ['1', null, NaN, 0, -1, 1.5, Infinity]) {
		expect(() => host.removeGroup(id)).toThrow(TypeError);
	}
	host.remove();
	expect(host.addGroup()).toBe(null);
	expect(host.removeGroup(1)).toBe(false);
	expect(host.groupCount).toBe(1);
	const missingTemplate = document.createElement('form-repeatable');
	const error = vi.spyOn(console, 'error').mockImplementation(() => {});
	document.body.append(missingTemplate);
	expect(missingTemplate.addGroup()).toBe(null);
	expect(error).toHaveBeenCalled();
	expect(missingTemplate.groupCount).toBe(0);
});

it('returns action metadata captured before listeners mutate state or their event snapshot', () => {
	const host = mount();
	host.addEventListener('form-repeatable:added', (event) => {
		host.removeGroup(event.detail.group.id);
		event.detail.group.id = -1;
		event.detail.group.index = -1;
	});
	const result = host.addGroup();
	expect(result).toMatchObject({ id: 2, index: 1 });
	expect(result.element.isConnected).toBe(false);
	expect(host.groupCount).toBe(1);
});
