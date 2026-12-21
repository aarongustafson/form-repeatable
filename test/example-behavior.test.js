import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { mount as mountEvents } from '../examples/event-logging/behavior.js';
import { mount as mountCommands } from '../examples/group-commands/behavior.js';
import { mount as mountForm } from '../examples/event-registration/behavior.js';

afterEach(() => {
	document.body.replaceChildren();
	vi.useRealTimers();
});

function fixture(name) {
	const root = document.createElement('div');
	root.innerHTML = readFileSync(`examples/${name}/example.html`, 'utf8');
	document.body.append(root);
	return root;
}

it('scopes translated event feedback and removes listeners before remounting', () => {
	const first = fixture('event-logging');
	const second = fixture('event-logging');
	const log = first.querySelector('#event-log');
	log.dataset.message = '{event} : groupes {count}';
	const dispose = mountEvents(first);
	const disposeSecond = mountEvents(second);
	const host = first.querySelector('form-repeatable');
	host.addGroup();
	expect(log.textContent).toContain('form-repeatable:added : groupes 2');
	expect(second.querySelector('#event-log').textContent).toBe('');
	dispose();
	host.addGroup();
	expect(log.textContent).toBe('');
	const disposeAgain = mountEvents(first);
	host.removeGroup(2);
	expect(log.textContent.match(/form-repeatable:removed/g)).toHaveLength(1);
	disposeAgain();
	disposeSecond();
});

it('cleans up command handlers without replacing edited fields', () => {
	const root = fixture('group-commands');
	const host = root.querySelector('form-repeatable');
	const input = host.shadowRoot.querySelector('input');
	input.value = 'Camille';
	const add = root.querySelector('#add-contact');
	const dispose = mountCommands(root);
	add.click();
	expect(host.groupCount).toBe(2);
	dispose();
	expect(add.disabled).toBe(true);
	add.disabled = false;
	add.click();
	expect(host.groupCount).toBe(2);
	const disposeAgain = mountCommands(root);
	add.click();
	expect(host.groupCount).toBe(3);
	expect(host.shadowRoot.querySelector('input')).toBe(input);
	expect(input.value).toBe('Camille');
	disposeAgain();
});

it('renders form values as text and cancels pending reset feedback on cleanup', () => {
	vi.useFakeTimers();
	const root = fixture('event-registration');
	const output = root.querySelector('#combined-output');
	output.dataset.heading = 'Données du formulaire';
	root.querySelector('#event-name').value = '<img src=x onerror=alert(1)>';
	const dispose = mountForm(root);
	expect(output.querySelector('h4').textContent).toBe(
		'Données du formulaire',
	);
	expect(output.querySelector('img')).toBeNull();
	expect(output.textContent).toContain('<img src=x onerror=alert(1)>');
	root.querySelector('form').dispatchEvent(new Event('reset'));
	dispose();
	vi.runAllTimers();
	expect(output.childNodes).toHaveLength(0);
});
