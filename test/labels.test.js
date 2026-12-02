import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	document.body.replaceChildren();
	document.head
		.querySelectorAll('[data-form-repeatable-config]')
		.forEach((element) => element.remove());
	vi.restoreAllMocks();
});

function configure(labels) {
	const script = document.createElement('script');
	script.type = 'application/json';
	script.setAttribute('data-form-repeatable-config', '');
	script.textContent = JSON.stringify(labels);
	document.head.append(script);
	return script;
}

it('renumbers a complete ordinal split across inline nodes', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML = Array.from({ length: 12 }, (_, index) => {
		const number = String(index + 1);
		return `<div><label>Entry <strong>${number.slice(0, -1)}</strong><em>${number.slice(-1)}</em><input name="entries[]"></label></div>`;
	}).join('');
	document.body.append(element);
	const tenth = element._groups[9].element;
	const strong = tenth.querySelector('strong');
	const em = tenth.querySelector('em');
	expect(tenth.querySelector('label').textContent).toBe('Entry 10');
	element.removeGroup(1);
	expect(tenth.querySelector('label').textContent).toBe('Entry 9');
	expect(tenth.querySelector('strong')).toBe(strong);
	expect(tenth.querySelector('em')).toBe(em);
});

it('fills and retains explicit placeholders split across inline nodes', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML =
		'<template><div><label>Entry <strong>{</strong><em>n}</em> / <span>{n}</span><input name="entries[]"></label></div></template>';
	document.body.append(element);
	const added = element.addGroup();
	const strong = added.element.querySelector('strong');
	const em = added.element.querySelector('em');
	expect(added.element.querySelector('label').textContent).toBe(
		'Entry 2 / 2',
	);
	element.removeGroup(1);
	expect(added.element.querySelector('label').textContent).toBe(
		'Entry 1 / 1',
	);
	expect(added.element.querySelector('strong')).toBe(strong);
	expect(added.element.querySelector('em')).toBe(em);
	expect(added.element.querySelector('span').textContent).toBe('1');
});

it('preserves text in all native labelable controls during automatic numbering', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML = `<div><label>Entry 1<output>Result 7</output><meter>Meter 8</meter><progress>Progress 9</progress><input name="entries[]"></label></div>`;
	document.body.append(element);
	const added = element.addGroup();
	expect(added.element.querySelector('output').textContent).toBe('Result 7');
	expect(added.element.querySelector('meter').textContent).toBe('Meter 8');
	expect(added.element.querySelector('progress').textContent).toBe(
		'Progress 9',
	);
	element.removeGroup(1);
	expect(added.element.querySelector('output').textContent).toBe('Result 7');
	expect(added.element.querySelector('meter').textContent).toBe('Meter 8');
	expect(added.element.querySelector('progress').textContent).toBe(
		'Progress 9',
	);
});

it('preserves non-ordinal text when a label is inside a legend', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML = `<fieldset><legend><label>Option 1 of 3<input name="entries[]"></label></legend></fieldset>`;
	document.body.append(element);
	const added = element.addGroup();
	expect(added.element.querySelector('label').textContent).toBe(
		'Option 1 of 3',
	);
});

it('preserves unrelated inline-node digits and each placeholder’s markup', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML = `<div><label>Version 4 / Entry <strong>1</strong><input name="entries[]"></label></div>`;
	document.body.append(element);
	const added = element.addGroup();
	const strong = added.element.querySelector('strong');
	expect(added.element.querySelector('label').textContent).toBe(
		'Version 4 / Entry 2',
	);
	element.removeGroup(1);
	expect(added.element.querySelector('label').textContent).toBe(
		'Version 4 / Entry 1',
	);
	expect(added.element.querySelector('strong')).toBe(strong);
	const explicit = document.createElement('form-repeatable');
	explicit.innerHTML =
		'<template><div><label>Entry <strong>{n}</strong> / <em>{n}</em><input name="entries[]"></label></div></template>';
	document.body.append(explicit);
	const group = explicit.addGroup();
	expect(group.element.querySelector('strong').textContent).toBe('2');
	expect(group.element.querySelector('em').textContent).toBe('2');
});

it.each(['{n}', ''])(
	'preserves inline markup and nested fields when filling template label text %j',
	(number) => {
		const element = document.createElement('form-repeatable');
		element.innerHTML = `<template><fieldset>
			<legend><em>Entry ${number}</em></legend>
			<label><span>Field ${number}</span><input name="entries[]" value="Default"></label>
			<label>Notes ${number}<textarea name="notes[]">Authored notes</textarea></label>
			<label>Choice ${number}<select name="choices[]"><option>Choice 9</option></select></label>
		</fieldset></template>`;
		document.body.append(element);
		const group = element.shadowRoot.querySelector('[part="group"]');
		expect(group.querySelector('legend em').textContent).toBe(
			`Entry ${number ? '1' : ''}`,
		);
		expect(group.querySelector('label span').textContent).toBe(
			`Field ${number ? '1' : ''}`,
		);
		expect(group.querySelector('input').value).toBe('Default');
		expect(group.querySelector('textarea').value).toBe('Authored notes');
		expect(group.querySelector('option').textContent).toBe('Choice 9');
		expect(element.addGroup().element.querySelector('input').value).toBe(
			'Default',
		);
	},
);

it('preserves descendants and edits when cloning and renumbering authored implicit labels', () => {
	const element = document.createElement('form-repeatable');
	element.innerHTML = `<div><label><strong>Entry 1</strong><input name="entries[]" value="Default"></label></div>`;
	document.body.append(element);
	const added = element.addGroup();
	const input = added.element.querySelector('input');
	expect(input).not.toBeNull();
	input.value = 'Edited';
	const strong = added.element.querySelector('strong');
	expect(strong.textContent).toBe('Entry 2');
	expect(element.removeGroup(1)).toBe(true);
	expect(added.element.querySelector('input')).toBe(input);
	expect(added.element.querySelector('strong')).toBe(strong);
	expect(strong.textContent).toBe('Entry 1');
	expect(input.value).toBe('Edited');
});

it('shares per-document defaults with reflected instance overrides and literal string values', () => {
	configure({ 'add-label': 'Ajouter {n}', 'remove-label': 'Retirer' });
	const first = mount();
	const second = mount();
	second.addLabel = 'Add a guest';
	expect(first.addLabel).toBe('Ajouter {n}');
	expect(first.removeLabel).toBe('Retirer');
	expect(second.addLabel).toBe('Add a guest');
	expect(second.removeLabel).toBe('Retirer');
	expect(first.hasAttribute('add-label')).toBe(false);
	expect(first.shadowRoot.querySelector('button.add').textContent).toBe(
		'Ajouter {n}',
	);
	second.addLabel = '';
	expect(second.addLabel).toBe('Ajouter {n}');
});

it('explicitly refreshes changed shared wording without rebuilding groups or cached form values', () => {
	const script = configure({ 'remove-label': 'Retirer' });
	const element = mount();
	const button = element.shadowRoot.querySelector('button.remove');
	const update = vi.spyOn(element, '_updateFormValue');
	script.textContent = JSON.stringify({ 'remove-label': 'Supprimer' });
	expect(button.textContent).toBe('Retirer');
	expect(element.refreshLabels()).toBe(true);
	expect(element.shadowRoot.querySelector('button.remove')).toBe(button);
	expect(button.textContent).toBe('Supprimer');
	expect(update).not.toHaveBeenCalled();
	element.remove();
	expect(element.refreshLabels()).toBe(false);
});

it('reports invalid shared configurations and keeps the last working wording through structural renders', () => {
	const script = configure({ 'add-label': 'Ajouter' });
	const element = mount();
	const report = vi.spyOn(console, 'error').mockImplementation(() => {});
	for (const text of [
		'{',
		'null',
		'[]',
		'{"unknown":"value"}',
		'{"add-label":42}',
		'{"remove-label":" "}',
	]) {
		script.textContent = text;
		expect(element.refreshLabels()).toBe(false);
		element.max = 4;
		expect(element.shadowRoot.querySelector('button.add').textContent).toBe(
			'Ajouter',
		);
	}
	expect(report).toHaveBeenCalledTimes(6);
	script.textContent = '{}';
	const duplicate = configure({});
	expect(element.refreshLabels()).toBe(false);
	duplicate.remove();
	script.setAttribute('src', '/labels.json');
	expect(element.refreshLabels()).toBe(false);
	script.removeAttribute('src');
	expect(element.refreshLabels()).toBe(true);
	expect(element.addLabel).toBe('Add Another');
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

it('clears contextual name overrides using shared defaults even when refresh cannot apply', () => {
	const script = document.createElement('script');
	script.type = 'application/json';
	script.setAttribute('data-form-repeatable-config', '');
	script.textContent = JSON.stringify({
		'remove-aria-label': '{group}: {label}',
	});
	document.head.append(script);
	const disconnected = mount();
	disconnected.removeAriaLabel = '{label} local {group}';
	disconnected.remove();
	disconnected.removeAriaLabel = null;
	expect(disconnected.removeAriaLabel).toBe('{group}: {label}');

	const rejected = mount();
	rejected.removeAriaLabel = '{label} local {group}';
	script.textContent = '{';
	vi.spyOn(console, 'error').mockImplementation(() => {});
	rejected.removeAriaLabel = '';
	expect(rejected.removeAriaLabel).toBe('{group}: {label}');
	expect(
		rejected.shadowRoot
			.querySelector('button.remove')
			.getAttribute('aria-label'),
	).toBe('Remove local Entry 1');
});

it('falls back to shared defaults after clearing overrides even when disconnected or a refresh fails', () => {
	const script = document.createElement('script');
	script.type = 'application/json';
	script.setAttribute('data-form-repeatable-config', '');
	script.textContent = JSON.stringify({
		'add-label': 'Shared add',
		'remove-label': 'Shared remove',
	});
	document.head.append(script);
	const disconnected = mount();
	disconnected.addLabel = 'Local add';
	disconnected.removeLabel = 'Local remove';
	disconnected.remove();
	disconnected.addLabel = null;
	disconnected.removeLabel = '';
	expect(disconnected.addLabel).toBe('Shared add');
	expect(disconnected.removeLabel).toBe('Shared remove');

	const rejected = mount();
	rejected.addLabel = 'Local add';
	rejected.removeLabel = 'Local remove';
	script.textContent = '{';
	vi.spyOn(console, 'error').mockImplementation(() => {});
	rejected.addLabel = '';
	rejected.removeLabel = null;
	expect(rejected.addLabel).toBe('Shared add');
	expect(rejected.removeLabel).toBe('Shared remove');
	expect(rejected.shadowRoot.querySelector('button.add').textContent).toBe(
		'Local add',
	);
	expect(rejected.shadowRoot.querySelector('button.remove').textContent).toBe(
		'Local remove',
	);
});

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

it('reorders contextual names with shared defaults, instance overrides, and single-pass literal substitutions', () => {
	configure({
		'remove-label': 'Retirer {group}',
		'remove-aria-label': '{group} : {label}',
	});
	const element = mount();
	const button = element.shadowRoot.querySelector('button.remove');
	expect(button.getAttribute('aria-label')).toBe('Entry 1 : Retirer {group}');
	element.removeAriaLabel = '{label} / {group}';
	expect(element.getAttribute('remove-aria-label')).toBe('{label} / {group}');
	expect(button.getAttribute('aria-label')).toBe('Retirer {group} / Entry 1');
	element.removeAriaLabel = null;
	expect(button.getAttribute('aria-label')).toBe('Entry 1 : Retirer {group}');
});

it('keeps working contextual names after invalid instance templates and supports groups without context', () => {
	const element = mount();
	const report = vi.spyOn(console, 'error').mockImplementation(() => {});
	const button = element.shadowRoot.querySelector('button.remove');
	for (const value of ['{group}', '{label} {unknown}', ' ']) {
		element.setAttribute('remove-aria-label', value);
		expect(button.getAttribute('aria-label')).toBe('Remove Entry 1');
	}
	expect(report).toHaveBeenCalledTimes(3);
	element.removeAriaLabel = '';
	element.shadowRoot.querySelector('label').remove();
	expect(element.refreshLabels()).toBe(true);
	expect(button.getAttribute('aria-label')).toBe('Remove');
});
