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
	formResetCallback(): void;
	formDisabledCallback(disabled: boolean): void;
}

declare global {
	interface HTMLElementTagNameMap {
		'form-repeatable': FormRepeatableElement;
	}
}
