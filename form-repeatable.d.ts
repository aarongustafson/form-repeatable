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
	get addLabel(): string;
	set addLabel(value: string | null | undefined);
	get removeLabel(): string;
	set removeLabel(value: string | null | undefined);
	get removeAriaLabel(): string;
	set removeAriaLabel(value: string | null | undefined);
	get min(): number;
	set min(value: number | '' | null | undefined);
	get max(): number | null;
	set max(value: number | '' | null | undefined);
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
