const labelDefaults = {
	'add-label': 'Add Another',
	'remove-label': 'Remove',
	'remove-aria-label': '{label} {group}',
};
const sharedConfigurations = new WeakMap();

function validateRemoveTemplate(template) {
	if (!template.includes('{label}'))
		throw new Error('remove-aria-label must include {label}.');
	for (const [, token] of template.matchAll(/\{([^{}]*)\}/g)) {
		if (!['label', 'group'].includes(token))
			throw new Error(
				`Unsupported token {${token}} in remove-aria-label.`,
			);
	}
}

function sharedLabels(document) {
	const scripts = document.querySelectorAll('[data-form-repeatable-config]');
	if (scripts.length > 1)
		throw new Error(
			'Use one form-repeatable configuration script per document.',
		);
	if (!scripts.length) return {};
	const script = scripts[0];
	if (
		script.localName !== 'script' ||
		script.type.trim().toLowerCase() !== 'application/json' ||
		script.hasAttribute('src') ||
		script.getAttribute('data-form-repeatable-config') !== ''
	)
		throw new Error(
			'Use an inline application/json script with an empty data-form-repeatable-config marker.',
		);
	const text = script.textContent;
	const cached = sharedConfigurations.get(script);
	if (cached?.text === text) return cached.labels;
	const labels = JSON.parse(text);
	if (!labels || typeof labels !== 'object' || Array.isArray(labels))
		throw new Error('Shared labels must be an object.');
	for (const [name, value] of Object.entries(labels)) {
		if (!Object.hasOwn(labelDefaults, name))
			throw new Error(`Unknown shared label: ${name}.`);
		if (typeof value !== 'string' || !value.trim())
			throw new Error(`${name} must be a nonempty string.`);
		if (name === 'remove-aria-label') validateRemoveTemplate(value);
	}
	sharedConfigurations.set(script, { text, labels });
	return labels;
}

/**
 * FormRepeatableElement - A web component that enables you to control the duplication of fields.
 * Single-instance component that manages repeatable field groups internally.
 *
 * @element form-repeatable
 *
 * @attr {string} add-label - Custom label for the "Add" button (default: "Add Another")
 * @attr {string} remove-label - Custom label for the "Remove" button (default: "Remove")
 * @attr {string} remove-aria-label - Complete contextual name using {label} and optional {group}
 * @attr {number} min - Minimum number of repeatable fields (default: 1, must be > 0)
 * @attr {number} max - Maximum number of repeatable fields (optional, must be > min)
 *
 * @fires form-repeatable:added - Fired when a new group is added
 * @fires form-repeatable:removed - Fired when a group is removed
 *
 * @csspart groups - Container for all field groups (default: CSS grid with 2-column layout)
 * @csspart group - Container for each field group and its controls (default: subgrid spanning both columns)
 * @csspart content - The container for the group's fields (default: column 1)
 * @csspart group-controls - The container for group-level control buttons (default: column 2, remove button)
 * @csspart controls - Shared part on the main Add container and per-group control containers
 * @csspart button - Both buttons (use ::part(button) to style all buttons)
 * @csspart add-button - The "Add Another" button
 * @csspart remove-button - The "Remove" button
 *
 * Default Styling:
 * - Uses CSS Grid with 2 columns (minmax(min-content, 2fr) and minmax(min-content, 1fr))
 * - Each group uses subgrid to align content with controls
 * - Content appears in column 1, group controls in column 2
 * - Global stylesheets are automatically adopted into the shadow DOM
 */
export class FormRepeatableElement extends HTMLElement {
	static formAssociated = true;
	static _globalStyleSheets = null;
	static _globalStylesInitialized = false;

	static get observedAttributes() {
		return [...Object.keys(labelDefaults), 'min', 'max'];
	}

	/**
	 * Get global stylesheets from the document, cached at class level
	 * @private
	 */
	static _getGlobalStyleSheets() {
		if (this._globalStylesInitialized) {
			return this._globalStyleSheets || [];
		}

		this._globalStylesInitialized = true;
		this._globalStyleSheets = [];

		try {
			for (const sheet of document.styleSheets) {
				try {
					// Test if we can access cssRules (will throw for CORS-blocked sheets)
					const rules = Array.from(sheet.cssRules);
					if (rules.length > 0) {
						const adoptedSheet = new CSSStyleSheet();
						const css = rules
							.map((rule) => rule.cssText)
							.join('\n');
						adoptedSheet.replaceSync(css);
						this._globalStyleSheets.push(adoptedSheet);
					}
				} catch (e) {
					// Skip CORS-blocked or inaccessible stylesheets
					console.debug(
						'form-repeatable: Skipping inaccessible stylesheet',
						sheet.href,
					);
				}
			}
		} catch (e) {
			console.warn('form-repeatable: Error loading global styles', e);
		}

		return this._globalStyleSheets;
	}

	/**
	 * Reset the global stylesheet cache (useful for testing or dynamic stylesheet changes)
	 * @public
	 */
	static resetGlobalStyles() {
		this._globalStyleSheets = null;
		this._globalStylesInitialized = false;
	}

	constructor() {
		super();
		this.attachShadow({ mode: 'open' });
		this._internals = this.attachInternals();
		this._template = null;
		this._groups = [];
		this._sharedLabels = { ...labelDefaults };
		this._labels = { ...labelDefaults };
		this._nextId = 1;
		this._disabled = false;
		this._disabledStates = new WeakMap();
		this._resetTimer = null;
		this._countRegex = /(.*)(\d+)(.*)/;
		this._listenersInitialized = false;
		this._handleShadowClick = this._handleShadowClick.bind(this);
		this._handleFormInteraction = this._handleFormInteraction.bind(this);

		// Adopt global stylesheets into shadow DOM
		this._adoptGlobalStyles();
	}

	/**
	 * Adopt global stylesheets into this shadow root
	 * @private
	 */
	_adoptGlobalStyles() {
		try {
			const globalSheets = this.constructor._getGlobalStyleSheets();
			if (globalSheets.length > 0) {
				this.shadowRoot.adoptedStyleSheets = [
					...globalSheets,
					...this.shadowRoot.adoptedStyleSheets,
				];
			}
		} catch (e) {
			console.warn('form-repeatable: Could not adopt global styles', e);
		}
	}

	connectedCallback() {
		this.__upgradeProperty('addLabel');
		this.__upgradeProperty('removeLabel');
		this.__upgradeProperty('removeAriaLabel');
		this.__upgradeProperty('min');
		this.__upgradeProperty('max');

		this.refreshLabels();
		if (this._groups.length === 0) {
			this._extractTemplate();
			this._initializeGroups();
			this._render();
		}
		this._updateFormValue();

		if (!this._listenersInitialized) {
			this.shadowRoot.addEventListener('click', this._handleShadowClick);
			// Native change events may not cross the shadow boundary.
			this.shadowRoot.addEventListener(
				'input',
				this._handleFormInteraction,
			);
			this.shadowRoot.addEventListener(
				'change',
				this._handleFormInteraction,
			);
			this._listenersInitialized = true;
		}
	}

	disconnectedCallback() {
		clearTimeout(this._resetTimer);
		this._resetTimer = null;
		if (!this._listenersInitialized) {
			return;
		}
		this.shadowRoot.removeEventListener('click', this._handleShadowClick);
		this.shadowRoot.removeEventListener(
			'input',
			this._handleFormInteraction,
		);
		this.shadowRoot.removeEventListener(
			'change',
			this._handleFormInteraction,
		);
		this._listenersInitialized = false;
	}

	attributeChangedCallback(name, oldValue, newValue) {
		if (oldValue === newValue) {
			return;
		}
		if (this.shadowRoot.children.length > 0) {
			if (Object.hasOwn(labelDefaults, name)) {
				this.refreshLabels();
				return;
			}
			this._render();
			this._updateFormValue();
		}
	}

	// Getters
	get addLabel() {
		return (
			this.getAttribute('add-label') || this._sharedLabels['add-label']
		);
	}
	set addLabel(value) {
		if (value === null || value === undefined || value === '') {
			this.removeAttribute('add-label');
		} else {
			this.setAttribute('add-label', String(value));
		}
	}

	get removeLabel() {
		return (
			this.getAttribute('remove-label') ||
			this._sharedLabels['remove-label']
		);
	}
	set removeLabel(value) {
		if (value === null || value === undefined || value === '') {
			this.removeAttribute('remove-label');
		} else {
			this.setAttribute('remove-label', String(value));
		}
	}

	/** Apply current document and instance wording without rebuilding groups. */
	refreshLabels() {
		if (!this.isConnected) return false;
		let labels;
		let shared;
		try {
			shared = { ...labelDefaults, ...sharedLabels(this.ownerDocument) };
			labels = { ...shared };
			for (const name of Object.keys(labelDefaults)) {
				labels[name] = this.getAttribute(name) || labels[name];
			}
			validateRemoveTemplate(labels['remove-aria-label']);
		} catch (error) {
			console.error('form-repeatable: Could not refresh labels.', error);
			return false;
		}
		this._sharedLabels = shared;
		this._labels = labels;
		this._updateLabels();
		return true;
	}

	get removeAriaLabel() {
		return (
			this.getAttribute('remove-aria-label') ||
			this._sharedLabels['remove-aria-label']
		);
	}
	set removeAriaLabel(value) {
		if (value === null || value === undefined || value === '') {
			this.removeAttribute('remove-aria-label');
		} else {
			this.setAttribute('remove-aria-label', String(value));
		}
	}

	get groupCount() {
		return this._groups.length;
	}

	addGroup() {
		if (!this.isConnected || this._disabled) return null;
		return this._addGroup();
	}

	removeGroup(id) {
		if (!Number.isSafeInteger(id) || id < 1) {
			throw new TypeError(
				'form-repeatable: removeGroup(id) requires a positive safe integer.',
			);
		}
		if (!this.isConnected || this._disabled) return false;
		return this._removeGroup(id);
	}

	_handleShadowClick(event) {
		const target =
			event.target instanceof HTMLElement
				? event.target.closest('button')
				: null;
		if (!target || !this.shadowRoot.contains(target)) {
			return;
		}
		const { add, removes } = this._getControls();
		if (target === add) {
			event.preventDefault();
			this._addGroup(target);
			return;
		}
		if (removes.includes(target)) {
			event.preventDefault();
			const groupId = parseInt(target.dataset.groupId || '', 10);
			if (!Number.isNaN(groupId)) {
				this._removeGroup(groupId, target);
			}
		}
	}

	_handleFormInteraction(event) {
		const target = event.target;
		if (
			target instanceof HTMLInputElement ||
			target instanceof HTMLTextAreaElement ||
			target instanceof HTMLSelectElement
		) {
			this._updateFormValue();
		}
	}

	get min() {
		const attr = this.getAttribute('min');
		if (!attr) {
			return 1;
		}

		const value = parseInt(attr, 10);
		// Check if the original string equals the parsed value (catches decimals)
		if (isNaN(value) || value <= 0 || attr !== value.toString()) {
			console.warn(
				`form-repeatable: Invalid min value "${attr}". Using default of 1.`,
			);
			return 1;
		}
		return value;
	}
	set min(value) {
		if (value === null || value === undefined || value === '') {
			this.removeAttribute('min');
			return;
		}
		const parsed = Number(value);
		if (Number.isInteger(parsed) && parsed > 0) {
			this.setAttribute('min', String(parsed));
			return;
		}
		console.warn(
			`form-repeatable: Invalid min value "${value}". Using default of 1.`,
		);
		this.removeAttribute('min');
	}

	get max() {
		const attr = this.getAttribute('max');
		const value = Number(attr);
		if (attr !== null) {
			if (!attr || /\D/.test(attr) || !Number.isInteger(value)) {
				console.warn(
					`form-repeatable: Invalid max value "${attr}". Ignoring max limit.`,
				);
				return null;
			}
			if (value <= this.min) {
				console.warn(
					`form-repeatable: max (${value}) must be greater than min (${this.min}). Ignoring max limit.`,
				);
				return null;
			}
		}
		return attr !== null ? value : null;
	}
	set max(value) {
		if (value === null || value === undefined || value === '') {
			this.removeAttribute('max');
			return;
		}
		const parsed = Number(value);
		if (!Number.isInteger(parsed) || parsed <= 0) {
			console.warn(
				`form-repeatable: Invalid max value "${value}". Ignoring max limit.`,
			);
			this.removeAttribute('max');
			return;
		}
		if (parsed <= this.min) {
			console.warn(
				`form-repeatable: max (${parsed}) must be greater than min (${this.min}). Ignoring max limit.`,
			);
			this.removeAttribute('max');
			return;
		}
		this.setAttribute('max', BigInt(parsed).toString());
	}

	__upgradeProperty(prop) {
		if (Object.prototype.hasOwnProperty.call(this, prop)) {
			const value = this[prop];
			delete this[prop];
			this[prop] = value;
		}
	}

	// Template extraction
	_extractTemplate() {
		// Check for explicit <template> element
		const templateEl = this.querySelector('template');
		if (templateEl) {
			this._template =
				templateEl.content.firstElementChild?.cloneNode(true);
			templateEl.remove();
			if (!this._template) {
				console.error('form-repeatable: <template> element is empty');
			}
			return;
		}

		// Use first child as template
		const firstChild = this.children[0];
		if (!firstChild) {
			console.error(
				'form-repeatable: No template or initial group found. Component requires at least one child element.',
			);
			return;
		}

		// Clone the first child to create template
		this._template = firstChild.cloneNode(true);

		// Convert numbered patterns to {n} placeholders
		this._templatize(this._template);
	}

	// Convert numeric patterns to {n} placeholders in template
	_templatize(element) {
		// Process all attributes
		for (const attr of element.attributes) {
			const match = attr.value.match(this._countRegex);
			if (match) {
				const [, prefix, number, suffix] = match;
				attr.value = `${prefix}{n}${suffix}`;
			}
		}

		// Process text content in specific elements
		this._replaceLabelText(element, this._countRegex, '$1{n}$3');

		// Recurse through children
		for (const child of element.children) {
			this._templatize(child);
		}
	}

	// Initialize groups from light DOM
	_initializeGroups() {
		// Move all existing children to shadow DOM as groups
		const children = Array.from(this.children);

		if (children.length === 0 && this._template) {
			// No initial groups, create one from template
			this._addGroup();
		} else {
			// Move existing children into shadow DOM
			children.forEach((child, index) => {
				const group = {
					id: this._nextId++,
					element: child,
					index: index,
				};
				this._groups.push(group);
			});
		}
	}

	// Add a new group
	_addGroup(focusedElement) {
		if (this.max !== null && this._groups.length >= this.max) {
			return null;
		}

		if (!this._template) {
			console.error(
				'form-repeatable: Cannot add group without a template',
			);
			return null;
		}

		const newElement = this._template.cloneNode(true);
		const groupNumber = this._groups.length + 1;

		// Replace {n} placeholders with actual number
		this._fillTemplate(newElement, groupNumber);

		const group = {
			id: this._nextId++,
			element: newElement,
			index: this._groups.length,
		};

		this._groups.push(group);
		this._render(focusedElement);
		this._updateFormValue();

		const snapshot = { ...group };
		this.dispatchEvent(
			new CustomEvent('form-repeatable:added', {
				bubbles: true,
				composed: true,
				detail: {
					group: { ...snapshot },
					groupCount: this._groups.length,
				},
			}),
		);
		return snapshot;
	}

	// Fill template placeholders with actual values
	_fillTemplate(element, number) {
		// Process all attributes
		for (const attr of element.attributes) {
			attr.value = attr.value.replace(/{n}/g, number);
		}

		// Process text content
		this._replaceLabelText(element, /{n}/g, String(number));

		// Recurse through children
		for (const child of element.children) {
			this._fillTemplate(child, number);
		}
	}

	_labelTextNodes(element) {
		if (element.tagName !== 'LABEL' && element.tagName !== 'LEGEND')
			return [];
		const walker = this.ownerDocument.createTreeWalker(
			element,
			NodeFilter.SHOW_TEXT,
			{
				acceptNode: (node) =>
					node.parentElement.closest('label, legend') !== element ||
					node.parentElement.closest(
						'input, select, textarea, button, output, meter, progress, script, style, template',
					)
						? NodeFilter.FILTER_REJECT
						: NodeFilter.FILTER_ACCEPT,
			},
		);
		const texts = [];
		let text;
		while ((text = walker.nextNode())) texts.push(text);
		return texts;
	}

	_replaceLabelText(element, pattern, replacement) {
		const texts = this._labelTextNodes(element);
		const ranges = [];
		let offset = 0;
		for (const node of texts) {
			ranges.push({
				node,
				start: offset,
				end: offset + node.data.length,
			});
			offset += node.data.length;
		}
		const changes = [];
		texts
			.map((node) => node.data)
			.join('')
			.replace(pattern, (...args) => {
				const original = args[0];
				const value = original.replace(pattern, replacement);
				let prefix = 0;
				while (
					prefix < original.length &&
					original[prefix] === value[prefix]
				)
					prefix += 1;
				let suffix = 0;
				while (
					suffix < original.length - prefix &&
					suffix < value.length - prefix &&
					original.at(-suffix - 1) === value.at(-suffix - 1)
				)
					suffix += 1;
				if (original !== value) {
					changes.push({
						start: args.at(-2) + prefix,
						end: args.at(-2) + original.length - suffix,
						value: value.slice(prefix, value.length - suffix),
					});
				}
				return value;
			});
		for (const change of changes.reverse()) {
			let inserted = false;
			for (const range of ranges) {
				if (
					change.start === change.end
						? change.start > range.end || change.end < range.start
						: change.start >= range.end || change.end <= range.start
				)
					continue;
				const start = Math.max(change.start - range.start, 0);
				const end = Math.min(
					change.end - range.start,
					range.end - range.start,
				);
				range.node.data =
					range.node.data.slice(0, start) +
					(inserted ? '' : change.value) +
					range.node.data.slice(end);
				inserted = true;
			}
		}
	}

	// Remove a group
	_removeGroup(groupId, focusedElement) {
		const index = this._groups.findIndex((g) => g.id === groupId);
		if (index === -1) return false;

		if (this._groups.length <= this.min) {
			return false;
		}

		const [removed] = this._groups.splice(index, 1);

		// Renumber remaining groups
		this._renumberGroups();

		this._render(focusedElement);
		this._updateFormValue();

		this.dispatchEvent(
			new CustomEvent('form-repeatable:removed', {
				bubbles: true,
				composed: true,
				detail: {
					group: { ...removed },
					groupCount: this._groups.length,
				},
			}),
		);
		return true;
	}

	// Renumber all groups sequentially
	_renumberGroups() {
		this._groups.forEach((group, index) => {
			group.index = index;
			const newNumber = index + 1;
			this._updateGroupNumber(group.element, newNumber);
		});
	}

	// Update numbering in a group's element
	_updateGroupNumber(element, number) {
		// Update attributes
		for (const attr of element.attributes) {
			const match = attr.value.match(this._countRegex);
			if (match) {
				const [, prefix, oldNumber, suffix] = match;
				attr.value = `${prefix}${number}${suffix}`;
			}
		}

		// Update text content
		this._replaceLabelText(
			element,
			this._countRegex,
			(_, prefix, oldNumber, suffix) => `${prefix}${number}${suffix}`,
		);

		// Recurse through children
		for (const child of element.children) {
			this._updateGroupNumber(child, number);
		}
	}

	// Update form value via ElementInternals
	_updateFormValue() {
		const formData = new FormData();

		this._groups.forEach((group) => {
			const inputs = group.element.querySelectorAll(
				'input, select, textarea',
			);
			inputs.forEach((input) => {
				if (input.name && !input.disabled) {
					if (input.type === 'checkbox' || input.type === 'radio') {
						if (input.checked) {
							formData.append(input.name, input.value || 'on');
						}
					} else if (input.type === 'file') {
						if (input.files) {
							Array.from(input.files).forEach((file) => {
								formData.append(input.name, file);
							});
						}
					} else {
						formData.append(input.name, input.value);
					}
				}
			});
		});

		this._internals.setFormValue(formData);
	}

	// Render the shadow DOM
	_render(focusedElement = this.shadowRoot.activeElement) {
		const previousControls = this._getControls();
		const focusedGroupIndex = focusedElement
			? Array.from(previousControls.groups?.children || []).findIndex(
					(group) => group.contains(focusedElement),
				)
			: -1;
		const canAdd = this.max === null || this._groups.length < this.max;
		const canRemove = this._groups.length > this.min;

		this.shadowRoot.innerHTML = `
			<style>
				:host {
					display: block;
				}

				.groups {
					display: grid;
					grid-template-columns: minmax(min-content, 2fr) minmax(min-content, 1fr);
					row-gap: .5rem;
					column-gap: 1rem;
				}

				.group {
					display: grid;
					grid-column: 1 / 3;
					grid-template-columns: subgrid;
					align-items: end;
				}

				.content {
					display: block;
				}

				.group-controls {
					display: block;
					align-self: inline-start;
				}

				.controls {
					display: block;
					margin-block-start: 1rem;
				}

				button {
					white-space: nowrap;
				}

				.group-controls:empty {
					display: none;
				}
			</style>
			<div part="groups" class="groups">
			${this._groups
				.map((group) => {
					const showRemove = canRemove;

					return `
					<div part="group" class="group" data-group-id="${group.id}">
						<div part="content" class="content"></div>
						<div part="controls group-controls" class="group-controls">
							${showRemove ? `<button part="button remove-button" class="remove" type="button" data-group-id="${group.id}"></button>` : ''}
						</div>
					</div>
				`;
				})
				.join('')}
			</div>
			<div part="controls" class="controls">
				${canAdd ? `<button part="button add-button" class="add" type="button"></button>` : ''}
			</div>
		`;

		// Move group elements into their content containers
		this._groups.forEach((group, index) => {
			const groupContainer =
				this.shadowRoot.querySelectorAll('[part="group"]')[index];
			const contentContainer =
				groupContainer.querySelector('[part="content"]');
			contentContainer.appendChild(group.element);
		});
		this._updateLabels();
		this._updateDisabledState();

		if (focusedElement) {
			let target = focusedElement;
			if (!this.shadowRoot.contains(target)) {
				const { add, removes } = this._getControls();
				target =
					focusedElement === previousControls.add
						? add || removes.at(-1)
						: removes[
								Math.min(
									Math.max(focusedGroupIndex, 0),
									removes.length - 1,
								)
							] || add;
			}
			target?.focus();
		}
	}

	_getControls() {
		const groups = this.shadowRoot.querySelector('[part="groups"]');
		return {
			groups,
			add: groups?.nextElementSibling?.querySelector(
				':scope > button.add',
			),
			removes: Array.from(
				groups?.querySelectorAll(
					':scope > [part="group"] > .group-controls > button.remove',
				) || [],
			),
		};
	}

	_updateLabels() {
		const { add, removes } = this._getControls();
		if (add) add.textContent = this._labels['add-label'];
		for (const button of removes) {
			button.textContent = this._labels['remove-label'];
			button.setAttribute(
				'aria-label',
				this._getRemoveLabel(button.closest('[part="group"]')),
			);
		}
	}

	// Get accessible label for remove button
	_getRemoveLabel(element) {
		const label = element.querySelector('label');
		const legend = element.querySelector('legend');
		const labelText = (label || legend)?.textContent.trim();

		return this._labels['remove-aria-label']
			.replace(/\{(label|group)\}/g, (_, token) =>
				token === 'label'
					? this._labels['remove-label']
					: labelText || '',
			)
			.trim();
	}

	// Form lifecycle callbacks
	formResetCallback() {
		const controlsByForm = new Map();
		for (const group of this._groups) {
			for (const control of group.element.querySelectorAll(
				'input, select, textarea',
			)) {
				const owner = control.form;
				if (!controlsByForm.has(owner)) controlsByForm.set(owner, []);
				controlsByForm.get(owner).push(control);
			}
		}
		// Different form owners can have independent, same-named radio groups.
		for (const controls of controlsByForm.values()) {
			const forms = controls.map((control) =>
				control.getAttribute('form'),
			);
			const form = this.ownerDocument.createElement('form');
			let id = 'form-repeatable-reset';
			while (
				this.shadowRoot.getElementById(id) ||
				this.shadowRoot.querySelector(`[form="${id}"]`)
			) {
				id += '-';
			}
			form.id = id;
			form.hidden = true;
			this.shadowRoot.append(form);
			try {
				for (const control of controls)
					control.setAttribute('form', id);
				// Native reset also clears dirty flags without moving the controls.
				HTMLFormElement.prototype.reset.call(form);
			} finally {
				controls.forEach((control, index) => {
					if (forms[index] === null) control.removeAttribute('form');
					else control.setAttribute('form', forms[index]);
				});
				this.shadowRoot.removeChild(form);
			}
		}
		this._updateFormValue();
		clearTimeout(this._resetTimer);
		this._resetTimer = setTimeout(() => {
			this._resetTimer = null;
			this._updateFormValue();
		}, 0);
	}

	formDisabledCallback(disabled) {
		this._disabled = disabled;
		this._updateDisabledState();
		this._updateFormValue();
	}

	_updateDisabledState() {
		for (const control of this.shadowRoot.querySelectorAll(
			'input, select, textarea, button',
		)) {
			if (this._disabled) {
				if (!this._disabledStates.has(control)) {
					this._disabledStates.set(control, control.disabled);
				}
				control.disabled = true;
			} else if (this._disabledStates.has(control)) {
				control.disabled = this._disabledStates.get(control);
				this._disabledStates.delete(control);
			}
		}
	}
}
