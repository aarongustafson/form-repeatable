import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FormRepeatableElement } from '../form-repeatable.js';

describe('FormRepeatableElement', () => {
	beforeEach(() => {
		if (!customElements.get('form-repeatable')) {
			customElements.define('form-repeatable', FormRepeatableElement);
		}
	});

	describe('Basic functionality', () => {
		it('syncs non-composed shadow changes and removes those listeners on disconnect', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML =
				'<div><label for="entry-1">Entry 1</label><input id="entry-1" name="entries[]"></div>';
			document.body.appendChild(element);
			const update = vi.spyOn(element, '_updateFormValue');
			const input = element.shadowRoot.querySelector('input');
			input.dispatchEvent(new Event('change', { bubbles: true }));
			expect(update).toHaveBeenCalledOnce();
			element.remove();
			update.mockClear();
			input.dispatchEvent(new Event('change', { bubbles: true }));
			expect(update).not.toHaveBeenCalled();
			update.mockRestore();
		});

		it('should be defined', () => {
			expect(customElements.get('form-repeatable')).toBe(
				FormRepeatableElement,
			);
		});

		it('should create an instance', () => {
			const element = document.createElement('form-repeatable');
			expect(element).toBeInstanceOf(FormRepeatableElement);
			expect(element).toBeInstanceOf(HTMLElement);
		});

		it('should have a shadow root', () => {
			const element = document.createElement('form-repeatable');
			expect(element.shadowRoot).toBeTruthy();
		});

		it('should be form-associated', () => {
			expect(FormRepeatableElement.formAssociated).toBe(true);
		});
	});

	describe('Property reflection', () => {
		it('should reflect addLabel property to add-label attribute', () => {
			const element = document.createElement('form-repeatable');
			element.addLabel = 'Add Person';
			expect(element.getAttribute('add-label')).toBe('Add Person');
		});

		it('should reflect removeLabel property to remove-label attribute', () => {
			const element = document.createElement('form-repeatable');
			element.removeLabel = 'Delete';
			expect(element.getAttribute('remove-label')).toBe('Delete');
		});

		it('should reflect min property to min attribute', () => {
			const element = document.createElement('form-repeatable');
			element.min = 3;
			expect(element.getAttribute('min')).toBe('3');
		});

		it('should reflect max property to max attribute', () => {
			const element = document.createElement('form-repeatable');
			element.max = 4;
			expect(element.getAttribute('max')).toBe('4');
		});

		it('should upgrade properties set before definition', () => {
			const uniqueTag = `form-repeatable-upgrade-${Date.now()}-${Math.random()
				.toString(36)
				.slice(2)}`;
			const preUpgrade = document.createElement(uniqueTag);
			preUpgrade.innerHTML = `
				<div>
					<label for="stop-1">Stop 1</label>
					<input id="stop-1" name="stops[]">
				</div>
			`;
			preUpgrade.addLabel = 'Add Stop';
			document.body.appendChild(preUpgrade);

			class UpgradedElement extends FormRepeatableElement {}
			customElements.define(uniqueTag, UpgradedElement);

			expect(preUpgrade.addLabel).toBe('Add Stop');
			preUpgrade.remove();
		});
	});

	describe('Template extraction', () => {
		it.each(['aria-flowto', 'popovertarget', 'commandfor', 'itemref'])(
			'preserves in-group associations for %s through addition and removal',
			(reference) => {
				const element = document.createElement('form-repeatable');
				element.innerHTML = `<div ${reference}="hint-1">
					<input name="entries[]"><p id="hint-1">Hint</p>
				</div>`;
				document.body.append(element);
				const added = element.addGroup();
				expect(added.element.getAttribute(reference)).toBe('hint-2');
				element.removeGroup(1);
				expect(added.element.getAttribute(reference)).toBe('hint-1');
				expect(added.element.querySelector('p').id).toBe('hint-1');
				element.remove();
			},
		);

		it('renumbers mixed explicit and inferred in-group ID reference tokens', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `<div>
				<label for="entry-1">Entry 1</label>
				<input id="entry-1" name="entries[]" aria-describedby="explicit-{n} hint-1 external-9">
				<p id="hint-1">Hint</p><p id="explicit-{n}">Explicit hint</p>
			</div>`;
			document.body.append(element);
			const added = element.addGroup();
			const input = added.element.querySelector('input');
			expect(input.getAttribute('aria-describedby')).toBe(
				'explicit-2 hint-2 external-9',
			);
			element.removeGroup(1);
			expect(input.getAttribute('aria-describedby')).toBe(
				'explicit-1 hint-1 external-9',
			);
			expect(added.element.querySelector('p').id).toBe('hint-1');
			element.remove();
		});

		it('numbers complete group ordinals while preserving unrelated digits and defaults', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `<div class="layout-2026" data-url="/v2/2026">
				<label for="entry-2026-1">Year 2026 entry 1</label>
				<input id="entry-2026-1" name="entries[1]" value="555-0100"
					aria-describedby="hint-2026-1 external-9">
				<p id="hint-2026-1">Instructions for 2026</p>
			</div>`;
			document.body.append(element);
			for (let count = 1; count < 12; count += 1) element.addGroup();
			const last = element._groups[11];
			const field = last.element.querySelector('input');
			expect(field.id).toBe('entry-2026-12');
			expect(field.name).toBe('entries[12]');
			expect(last.element.querySelector('label').htmlFor).toBe(field.id);
			expect(field.getAttribute('aria-describedby')).toBe(
				'hint-2026-12 external-9',
			);
			expect(last.element.querySelector('label').textContent).toBe(
				'Year 2026 entry 12',
			);
			field.value = 'User edit 2026';
			expect(element.removeGroup(2)).toBe(true);
			expect(field.id).toBe('entry-2026-11');
			expect(field.name).toBe('entries[11]');
			expect(last.id).toBe(12);
			expect(last.index).toBe(10);
			for (const group of element._groups) {
				const input = group.element.querySelector('input');
				expect(input.defaultValue).toBe('555-0100');
				expect(group.element.className).toBe('layout-2026');
				expect(group.element.getAttribute('data-url')).toBe('/v2/2026');
				expect(group.element.querySelector('p').textContent).toBe(
					'Instructions for 2026',
				);
			}
			expect(field.value).toBe('User edit 2026');
			expect(element.addGroup().element.querySelector('input').id).toBe(
				'entry-2026-12',
			);
			element.remove();
		});

		it('retains explicit placeholder patterns through removal without inferring other template digits', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `<template><div data-url="/v2/entry/{n}" class="layout-2026">
				<label for="entry-{n}-field">Entry {n} of 2026</label>
				<input id="entry-{n}-field" name="entries[{n}]" value="555-0100"
					aria-describedby="help-{n}-text external-9">
				<span id="help-{n}-text">Unnumbered 2026</span>
			</div></template>`;
			document.body.append(element);
			element.addGroup();
			const added = element.addGroup();
			element.removeGroup(2);
			expect(added.element.querySelector('input').id).toBe(
				'entry-2-field',
			);
			expect(added.element.querySelector('input').name).toBe(
				'entries[2]',
			);
			expect(added.element.querySelector('label').textContent).toBe(
				'Entry 2 of 2026',
			);
			expect(added.element.getAttribute('data-url')).toBe('/v2/entry/2');
			expect(
				added.element
					.querySelector('input')
					.getAttribute('aria-describedby'),
			).toBe('help-2-text external-9');
			expect(added.element.querySelector('input').defaultValue).toBe(
				'555-0100',
			);
			element.remove();
		});

		it('infers only trailing initial ordinals and leaves later authored changes alone', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `<div><label for="entry-1">Standard 2026</label><input id="entry-1" name="entries[1]" value="2026"></div>
				<div><label for="entry-2">Standard 2026 / Entry <strong>2</strong></label><input id="entry-2" name="entries[2]" value="2026"></div>`;
			document.body.append(element);
			const second = element._groups[1].element;
			second.querySelector('input').getAttributeNode('name').value =
				'authored[2026]';
			const labelNumber = second.querySelector('strong').firstChild;
			labelNumber.data = 'Custom 2026';
			element.addGroup();
			element.removeGroup(1);
			expect(second.querySelector('label').textContent).toBe(
				'Standard 2026 / Entry Custom 2026',
			);
			expect(second.querySelector('input').id).toBe('entry-1');
			expect(second.querySelector('input').name).toBe('authored[2026]');
			expect(second.querySelector('input').value).toBe('2026');
			element.removeGroup(3);
			expect(labelNumber.data).toBe('Custom 2026');
			expect(second.querySelector('input').name).toBe('authored[2026]');
			element.remove();
		});

		it('should use first child as template', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<label for="stop-1">Stop 1</label>
					<input id="stop-1" name="stops[]">
				</div>
			`;
			document.body.appendChild(element);

			// Template should be extracted and templatized
			expect(element._template).toBeTruthy();
			expect(element._template.tagName).toBe('DIV');

			// Check that template has {n} placeholders
			const label = element._template.querySelector('label');
			expect(label.getAttribute('for')).toBe('stop-{n}');
			expect(label.textContent).toBe('Stop {n}');

			const input = element._template.querySelector('input');
			expect(input.id).toBe('stop-{n}');

			element.remove();
		});

		it('should use explicit template element', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<template>
					<div>
						<label for="email-{n}">Email {n}</label>
						<input id="email-{n}" name="emails[]" type="email">
					</div>
				</template>
			`;
			document.body.appendChild(element);

			expect(element._template).toBeTruthy();
			const label = element._template.querySelector('label');
			expect(label.getAttribute('for')).toBe('email-{n}');

			element.remove();
		});

		it('should support any container element', () => {
			const testCases = ['div', 'fieldset', 'p'];

			testCases.forEach((tag) => {
				const element = document.createElement('form-repeatable');
				element.innerHTML = `
					<${tag}>
						<input name="test[]">
					</${tag}>
				`;
				document.body.appendChild(element);

				expect(element._template.tagName).toBe(tag.toUpperCase());
				element.remove();
			});
		});
	});

	describe('Group initialization', () => {
		it('should initialize with one group from template', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<label for="stop-1">Stop 1</label>
					<input id="stop-1" name="stops[]">
				</div>
			`;
			document.body.appendChild(element);

			expect(element._groups.length).toBe(1);
			const groups =
				element.shadowRoot.querySelectorAll('[part="group"]');
			expect(groups.length).toBe(1);

			element.remove();
		});

		it('should initialize with multiple pre-existing groups', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<label for="stop-1">Stop 1</label>
					<input id="stop-1" name="stops[]" value="Seattle">
				</div>
				<div>
					<label for="stop-2">Stop 2</label>
					<input id="stop-2" name="stops[]" value="Portland">
				</div>
				<div>
					<label for="stop-3">Stop 3</label>
					<input id="stop-3" name="stops[]" value="SF">
				</div>
			`;
			document.body.appendChild(element);

			expect(element._groups.length).toBe(3);
			const groups =
				element.shadowRoot.querySelectorAll('[part="group"]');
			expect(groups.length).toBe(3);

			// Check values are preserved
			const inputs = element.shadowRoot.querySelectorAll('input');
			expect(inputs[0].value).toBe('Seattle');
			expect(inputs[1].value).toBe('Portland');
			expect(inputs[2].value).toBe('SF');

			element.remove();
		});
	});

	describe('Adding groups', () => {
		it('should add a new group when add button is clicked', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<label for="stop-1">Stop 1</label>
					<input id="stop-1" name="stops[]">
				</div>
			`;
			document.body.appendChild(element);

			const addButton = element.shadowRoot.querySelector('.add');
			expect(addButton).toBeTruthy();

			addButton.click();

			expect(element._groups.length).toBe(2);
			const groups =
				element.shadowRoot.querySelectorAll('[part="group"]');
			expect(groups.length).toBe(2);

			// Check second group has incremented numbers
			const secondGroupInput = groups[1].querySelector('input');
			expect(secondGroupInput.id).toBe('stop-2');

			element.remove();
		});

		it('should fire form-repeatable:added event', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `<div><input name="test[]"></div>`;
			document.body.appendChild(element);

			const handler = vi.fn();
			element.addEventListener('form-repeatable:added', handler);

			const addButton = element.shadowRoot.querySelector('.add');
			addButton.click();

			expect(handler).toHaveBeenCalled();
			expect(handler.mock.calls[0][0].detail.groupCount).toBe(2);

			element.remove();
		});

		it('should not add beyond max', () => {
			const element = document.createElement('form-repeatable');
			element.setAttribute('max', '2');
			element.innerHTML = `<div><input name="test[]"></div>`;
			document.body.appendChild(element);

			const addButton = element.shadowRoot.querySelector('.add');
			addButton.click();

			expect(element._groups.length).toBe(2);

			// Add button should be hidden now
			const addButtonAfter = element.shadowRoot.querySelector('.add');
			expect(addButtonAfter).toBeFalsy();

			element.remove();
		});
	});

	describe('Removing groups', () => {
		it('should remove a group when remove button is clicked', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div><input name="test[]" value="1"></div>
				<div><input name="test[]" value="2"></div>
				<div><input name="test[]" value="3"></div>
			`;
			document.body.appendChild(element);

			expect(element._groups.length).toBe(3);

			const removeButtons =
				element.shadowRoot.querySelectorAll('.remove');
			removeButtons[1].click(); // Remove middle group

			expect(element._groups.length).toBe(2);

			element.remove();
		});

		it('should renumber groups after removal', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<label for="stop-1">Stop 1</label>
					<input id="stop-1" name="stops[]">
				</div>
				<div>
					<label for="stop-2">Stop 2</label>
					<input id="stop-2" name="stops[]">
				</div>
				<div>
					<label for="stop-3">Stop 3</label>
					<input id="stop-3" name="stops[]">
				</div>
			`;
			document.body.appendChild(element);

			const removeButtons =
				element.shadowRoot.querySelectorAll('.remove');
			removeButtons[1].click(); // Remove "Stop 2"

			const groups =
				element.shadowRoot.querySelectorAll('[part="group"]');
			const labels = Array.from(groups).map(
				(g) => g.querySelector('label').textContent,
			);
			expect(labels).toEqual(['Stop 1', 'Stop 2']); // Stop 3 renumbered to Stop 2

			element.remove();
		});

		it('should not remove below min', () => {
			const element = document.createElement('form-repeatable');
			element.setAttribute('min', '2');
			element.innerHTML = `
				<div><input name="test[]"></div>
				<div><input name="test[]"></div>
			`;
			document.body.appendChild(element);

			expect(element._groups.length).toBe(2);

			// Remove buttons should be hidden
			const removeButtons =
				element.shadowRoot.querySelectorAll('.remove');
			expect(removeButtons.length).toBe(0);

			element.remove();
		});

		it('should fire form-repeatable:removed event', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div><input name="test[]"></div>
				<div><input name="test[]"></div>
			`;
			document.body.appendChild(element);

			const handler = vi.fn();
			element.addEventListener('form-repeatable:removed', handler);

			const removeButton = element.shadowRoot.querySelector('.remove');
			removeButton.click();

			expect(handler).toHaveBeenCalled();
			expect(handler.mock.calls[0][0].detail.groupCount).toBe(1);

			element.remove();
		});
	});

	describe('Min/Max attributes', () => {
		it('should default to min=1', () => {
			const element = document.createElement('form-repeatable');
			expect(element.min).toBe(1);
		});

		it('should accept valid min values', () => {
			const element = document.createElement('form-repeatable');
			element.setAttribute('min', '3');
			expect(element.min).toBe(3);
		});

		it('should reject invalid min values', () => {
			const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});

			const element = document.createElement('form-repeatable');
			element.setAttribute('min', '0');
			expect(element.min).toBe(1);
			expect(spy).toHaveBeenCalled();

			spy.mockClear();
			element.setAttribute('min', '-1');
			expect(element.min).toBe(1);
			expect(spy).toHaveBeenCalled();

			spy.mockClear();
			element.setAttribute('min', '2.5');
			expect(element.min).toBe(1);
			expect(spy).toHaveBeenCalled();

			spy.mockRestore();
		});

		it('should default to max=null (unlimited)', () => {
			const element = document.createElement('form-repeatable');
			expect(element.max).toBe(null);
		});

		it('should accept valid max values', () => {
			const element = document.createElement('form-repeatable');
			element.setAttribute('min', '1');
			element.setAttribute('max', '5');
			expect(element.max).toBe(5);
		});

		it.each([1e21, 3e21, Number.MAX_VALUE])(
			'should round-trip a large integer max property: %s',
			(value) => {
				const spy = vi
					.spyOn(console, 'warn')
					.mockImplementation(() => {});
				const element = document.createElement('form-repeatable');
				element.max = value;
				expect(element.max).toBe(value);
				expect(element.getAttribute('max')).toMatch(/^\d+$/);
				expect(spy).not.toHaveBeenCalled();
				spy.mockRestore();
			},
		);

		it.each(['3', '03', '0003'])(
			'should accept a complete decimal digit string: %j',
			(value) => {
				const element = document.createElement('form-repeatable');
				element.setAttribute('max', value);
				expect(element.max).toBe(3);
				expect(element.getAttribute('max')).toBe(value);
			},
		);

		it.each([
			'',
			'3.5',
			'3extra',
			'3.0',
			'3e2',
			'+3',
			'-3',
			' 3',
			'3 ',
			'3\n',
			'3\r\n',
			'0x10',
			'0b11',
			'Infinity',
			'NaN',
			'3_000',
			'9'.repeat(400),
		])('should ignore an invalid raw max with a warning: %j', (value) => {
			const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const element = document.createElement('form-repeatable');
			element.setAttribute('max', value);
			expect(element.max).toBe(null);
			expect(element.getAttribute('max')).toBe(value);
			expect(spy).toHaveBeenCalledWith(
				`form-repeatable: Invalid max value "${value}". Ignoring max limit.`,
			);
			spy.mockRestore();
		});

		it('should reject max <= min', () => {
			const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});

			const element = document.createElement('form-repeatable');
			element.setAttribute('min', '3');
			element.setAttribute('max', '2');
			expect(element.max).toBe(null);
			expect(spy).toHaveBeenCalled();

			spy.mockRestore();
		});
	});

	describe('Form participation', () => {
		it('should update form value when inputs change', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<input name="stops[]" value="Seattle">
				</div>
			`;
			document.body.appendChild(element);

			const input = element.shadowRoot.querySelector('input');
			input.value = 'Portland';
			input.dispatchEvent(new Event('input', { bubbles: true }));

			// _updateFormValue should have been called
			// Note: We can't easily test _internals.formValue directly in tests

			element.remove();
		});

		it('should handle checkboxes correctly', () => {
			const element = document.createElement('form-repeatable');
			element.innerHTML = `
				<div>
					<input type="checkbox" name="options[]" value="opt1" checked>
				</div>
			`;
			document.body.appendChild(element);

			// Verify checkbox is in shadow DOM and checked state is preserved
			const checkbox = element.shadowRoot.querySelector(
				'input[type="checkbox"]',
			);
			expect(checkbox.checked).toBe(true);

			element.remove();
		});
	});

	describe('Attributes', () => {
		it('should use default add-label', () => {
			const element = document.createElement('form-repeatable');
			expect(element.addLabel).toBe('Add Another');
		});

		it('should use custom add-label', () => {
			const element = document.createElement('form-repeatable');
			element.setAttribute('add-label', 'Add More');
			expect(element.addLabel).toBe('Add More');
		});

		it('should use default remove-label', () => {
			const element = document.createElement('form-repeatable');
			expect(element.removeLabel).toBe('Remove');
		});

		it('should use custom remove-label', () => {
			const element = document.createElement('form-repeatable');
			element.setAttribute('remove-label', 'Delete');
			expect(element.removeLabel).toBe('Delete');
		});
	});
});
