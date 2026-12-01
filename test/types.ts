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
