import {
	FormRepeatableElement,
	type FormRepeatableGroup,
	type FormRepeatableGroupEventDetail,
} from '@aarongustafson/form-repeatable';

const component: FormRepeatableElement =
	document.createElement('form-repeatable');

component.addEventListener('form-repeatable:added', (event) => {
	const detail: FormRepeatableGroupEventDetail = event.detail;
	const group: FormRepeatableGroup = detail.group;
	const id: number = group.id;
	const element: Element = group.element;
	const index: number = group.index;
	const count: number = detail.groupCount;
	console.log(id, element, index, count);
	// @ts-expect-error Snapshot metadata is read-only.
	group.index = 4;
	// @ts-expect-error Group counts are numbers, not strings.
	const invalid: string = detail.groupCount;
	console.log(invalid);
});

component.addEventListener('form-repeatable:removed', (event) => {
	const detail: FormRepeatableGroupEventDetail = event.detail;
	console.log(detail.group.element, detail.groupCount);
});

component.removeAriaLabel = null;
const name: string = component.removeAriaLabel;
const refreshed: boolean = component.refreshLabels();
console.log(name, refreshed);

for (const reset of [null, undefined, ''] as const) {
	component.addLabel = reset;
	component.removeLabel = reset;
	component.removeAriaLabel = reset;
	component.min = reset;
	component.max = reset;
	const addLabel: string = component.addLabel;
	const removeLabel: string = component.removeLabel;
	const removeAriaLabel: string = component.removeAriaLabel;
	const min: number = component.min;
	const max: number | null = component.max;
	console.log(addLabel, removeLabel, removeAriaLabel, min, max);
}
component.addLabel = 'Add entry';
component.removeLabel = 'Remove entry';
component.min = 2;
component.max = 5;
// @ts-expect-error Labels accept strings or reset values, not numbers.
component.addLabel = 3;
// @ts-expect-error Labels accept strings or reset values, not booleans.
component.removeLabel = false;
// @ts-expect-error Numeric strings are not part of the declared limit API.
component.min = '2';
// @ts-expect-error Numeric strings are not part of the declared limit API.
component.max = '5';
// @ts-expect-error The minimum getter remains non-nullable.
const nullMin: null = component.min;
// @ts-expect-error The maximum getter never returns a reset string.
const emptyMax: '' = component.max;
console.log(nullMin, emptyMax);

const added: FormRepeatableGroup | null = component.addGroup();
const count: number = component.groupCount;
if (added) {
	const removed: boolean = component.removeGroup(added.id);
	console.log(removed, count);
}
// @ts-expect-error Count is read-only state, not configuration.
component.groupCount = 3;
// @ts-expect-error IDs are numbers, not strings.
component.removeGroup('2');
