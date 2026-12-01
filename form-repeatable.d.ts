export interface FormRepeatableGroup {
	readonly id: number;
	readonly element: Element;
	readonly index: number;
}

export interface FormRepeatableGroupEventDetail {
	readonly group: FormRepeatableGroup;
	readonly groupCount: number;
}

export declare class FormRepeatableElement extends HTMLElement {
	static formAssociated: boolean;
	static resetGlobalStyles(): void;
	addLabel: string;
	removeLabel: string;
	get removeAriaLabel(): string;
	set removeAriaLabel(value: string | null | undefined);
	min: number;
	max: number | null;
	refreshLabels(): boolean;
	readonly groupCount: number;
	addGroup(): FormRepeatableGroup | null;
	removeGroup(id: number): boolean;
	formResetCallback(): void;
	formDisabledCallback(disabled: boolean): void;
}

declare global {
	interface HTMLElementEventMap {
		'form-repeatable:added': CustomEvent<FormRepeatableGroupEventDetail>;
		'form-repeatable:removed': CustomEvent<FormRepeatableGroupEventDetail>;
	}

	interface HTMLElementTagNameMap {
		'form-repeatable': FormRepeatableElement;
	}
}
