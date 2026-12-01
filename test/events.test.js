import { afterEach, expect, it } from 'vitest';

afterEach(() => document.body.replaceChildren());

function mount() {
	const element = document.createElement('form-repeatable');
	element.innerHTML = [1, 2, 3]
		.map(
			(index) =>
				`<div><label>Entry ${index}<input name="entries[]"></label></div>`,
		)
		.join('');
	document.body.append(element);
	return element;
}

it('reports the current zero-based removed index after earlier groups have been removed', () => {
	const element = mount();
	const removed = [];
	element.addEventListener('form-repeatable:removed', (event) => {
		removed.push(event.detail);
	});
	element.shadowRoot.querySelector('button.remove').click();
	element.shadowRoot.querySelectorAll('button.remove')[1].click();
	expect(removed.map((detail) => detail.group.index)).toEqual([0, 1]);
	expect(removed.map((detail) => detail.groupCount)).toEqual([2, 1]);
});

it('isolates event metadata from internal group records and later index updates', () => {
	const element = mount();
	let snapshot;
	element.addEventListener('form-repeatable:added', (event) => {
		snapshot = event.detail.group;
	});
	element.shadowRoot.querySelector('button.add').click();
	const id = snapshot.id;
	const groupElement = snapshot.element;
	element.shadowRoot.querySelector('button.remove').click();
	expect(snapshot.index).toBe(3);
	snapshot.id = -1;
	snapshot.index = 100;
	element.shadowRoot
		.querySelector(`button.remove[data-group-id="${id}"]`)
		.click();
	expect(element.shadowRoot.contains(groupElement)).toBe(false);
	expect(element._groups.map((group) => group.index)).toEqual([0, 1]);
});
