import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

it('resynchronizes after reset without overwriting newer edits and cancels pending work on disconnect', () => {
	vi.useFakeTimers();
	const host = document.createElement('form-repeatable');
	host.innerHTML = '<div><input name="entry" value="Original"></div>';
	document.body.append(host);
	const input = host.shadowRoot.querySelector('input');
	const value = vi.spyOn(host._internals, 'setFormValue');
	host.formResetCallback();
	input.value = 'Newer edit';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	value.mockClear();
	vi.runAllTimers();
	expect(value).toHaveBeenCalledOnce();
	expect(value.mock.lastCall[0].get('entry')).toBe('Newer edit');
	host.formResetCallback();
	value.mockClear();
	host.remove();
	vi.runAllTimers();
	expect(value).not.toHaveBeenCalled();
});
