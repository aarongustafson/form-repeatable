import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function mount() {
	const element = document.createElement('form-repeatable');
	element.innerHTML = `
		<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]" value="First"></div>
		<div><label for="entry-2">Entry 2</label><input id="entry-2" name="entries[]" value="Second"></div>
	`;
	document.body.append(element);
	return element;
}

it('updates only generated controls when authored buttons reuse action classes', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML = `
		<div><label>Entry 1</label>
			<button class="add" type="button" aria-label="Authored add"><span>Choose</span></button>
			<button class="remove" type="button" aria-label="Authored remove"><span>Clear</span></button>
		</div>
		<div><label>Entry 2</label></div>`;
	document.body.append(element);
	const root = element.shadowRoot;
	const content = root.querySelector('[part="content"]');
	const add = content.querySelector('.add');
	const remove = content.querySelector('.remove');
	for (const update of [
		() => {},
		() => {
			element.addLabel = 'Add entry';
			element.removeLabel = 'Delete';
		},
		() => {
			element.max = 4;
		},
	]) {
		update();
		expect(add.innerHTML).toBe('<span>Choose</span>');
		expect(remove.innerHTML).toBe('<span>Clear</span>');
		expect(add.getAttribute('aria-label')).toBe('Authored add');
		expect(remove.getAttribute('aria-label')).toBe('Authored remove');
		expect(root.querySelector('[part~="add-button"]').textContent).toBe(
			element.addLabel,
		);
		expect(root.querySelector('[part~="remove-button"]').textContent).toBe(
			element.removeLabel,
		);
	}
});

it('updates label properties and attributes without replacing controls or resynchronizing form data', () => {
	const element = mount();
	const root = element.shadowRoot;
	const buttons = [...root.querySelectorAll('button')];
	const groups = [...root.querySelectorAll('[part="group"]')];
	const input = root.querySelector('input');
	input.value = 'Edited';
	const update = vi.spyOn(element, '_updateFormValue');
	const added = vi.fn();
	const removed = vi.fn();
	element.addEventListener('form-repeatable:added', added);
	element.addEventListener('form-repeatable:removed', removed);

	element.addLabel = 'Add entry';
	element.setAttribute('remove-label', 'Delete');

	expect([...root.querySelectorAll('button')]).toEqual(buttons);
	expect([...root.querySelectorAll('[part="group"]')]).toEqual(groups);
	expect(input.value).toBe('Edited');
	expect(root.querySelector('button.add').textContent).toBe('Add entry');
	expect(root.querySelector('button.remove').textContent).toBe('Delete');
	expect(root.querySelector('button.remove').getAttribute('aria-label')).toBe(
		'Delete Entry 1',
	);
	expect(update).not.toHaveBeenCalled();
	expect(added).not.toHaveBeenCalled();
	expect(removed).not.toHaveBeenCalled();

	element.removeAttribute('add-label');
	element.removeLabel = '';
	expect(root.querySelector('button.add').textContent).toBe('Add Another');
	expect(root.querySelector('button.remove').textContent).toBe('Remove');
	expect([...root.querySelectorAll('button')]).toEqual(buttons);
});

it('treats action labels and authored group context as literal text on initial and later renders', () => {
	const element = document.createElement('form-repeatable');
	const text = '<b>Delete</b> "quoted" & literal';
	element.addLabel = text;
	element.removeLabel = text;
	element.innerHTML = `
		<div><label>&lt;i&gt;Entry 1&lt;/i&gt; "quoted"</label><input name="entries[]"></div>
		<div><label>Entry 2</label><input name="entries[]"></div>
	`;
	document.body.append(element);
	const root = element.shadowRoot;

	expect(root.querySelector('button.add').textContent).toBe(text);
	expect(root.querySelector('button.remove').textContent).toBe(text);
	expect(root.querySelector('button.remove').getAttribute('aria-label')).toBe(
		`${text} <i>Entry 1</i> "quoted"`,
	);
	expect(root.querySelector('button b, button i')).toBeNull();

	element.max = 4;
	expect(root.querySelector('button.add').textContent).toBe(text);
	expect(root.querySelector('button b, button i')).toBeNull();
});
