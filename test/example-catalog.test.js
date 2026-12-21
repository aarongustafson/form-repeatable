import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('preserves walkthrough order, translations, and behavior in the published catalog', () => {
	const catalog = JSON.parse(readFileSync('examples/catalog.json', 'utf8'));
	expect(catalog.examples.map(({ id }) => id)).toEqual([
		'travel-stops',
		'contact-information',
		'email-template',
		'team-members',
		'guest-information',
		'education-history',
		'shopping-list',
		'spanish-labels',
		'event-registration',
		'group-commands',
		'event-logging',
		'styled-buttons',
		'contact-emails',
		'limited-emails',
		'shared-french-wording',
	]);
	expect(
		catalog.examples.find(({ id }) => id === 'spanish-labels').lang,
	).toBe('es');
	expect(
		catalog.examples.find(({ id }) => id === 'shared-french-wording')
			.storybook,
	).toBe(false);
	for (const id of [
		'event-registration',
		'group-commands',
		'event-logging',
	]) {
		const example = catalog.examples.find((entry) => entry.id === id);
		expect(example.behavior).toContain('export function mount(root)');
		expect(example.html).not.toContain('<script');
	}
	const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
	expect(pkg.exports['./examples/catalog.json']).toBe(
		'./examples/catalog.json',
	);
	expect(pkg.files).toContain('examples/catalog.json');
	const esm = catalog.examples.find(({ id }) => id === 'contact-emails');
	expect(esm.sources.map(({ file }) => file)).toEqual([
		'head.html',
		'registration.html',
		'example.html',
	]);
});
