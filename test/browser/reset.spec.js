import { test, expect } from '@playwright/test';

async function mount(page) {
	const fields = `<div>
		<input aria-label="Entry" name="entries[]" value="Original">
		<textarea aria-label="Notes" name="notes">Original notes</textarea>
		<input aria-label="Agreed" name="agreed" type="checkbox" checked>
		<input aria-label="First choice" name="choice-1" type="radio" value="First" checked>
		<input aria-label="Other choice" name="choice-1" type="radio" value="Other">
		<input aria-label="Files" name="files" type="file">
		<select aria-label="Default choice" name="single"><option>First</option><option selected>Default</option><option>Last</option></select>
		<select aria-label="Fallback choice" name="fallback"><option disabled>Unavailable</option><optgroup disabled label="Unavailable"><option>Also unavailable</option></optgroup><option>Available</option><option>Last</option></select>
		<select aria-label="Listbox" size="2"><option>First</option><option>Last</option></select>
		<select aria-label="Multiple choices" name="multiple" multiple><option selected>First</option><option>Other</option><option selected>Last</option></select>
		<select aria-label="Last default wins"><option selected>First</option><option selected>Last</option></select>
		<select aria-label="No default choices" multiple><option>First</option><option>Last</option></select>
	</div>`;
	await page.route('**/test/reset', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Reset repeatable groups</title>
			<script type="module" src="/define.js"></script>
			<form id="native">${fields}</form>
			<form id="enhanced"><form-repeatable>${fields}</form-repeatable></form></html>`,
		}),
	);
	await page.goto('/test/reset');
	await expect(page.locator('form-repeatable button.add')).toBeVisible();
}

test('native reset restores mixed fields and select defaults without replacing groups', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(async () => {
		const native = document.querySelector('#native');
		const form = document.querySelector('#enhanced');
		const host = form.querySelector('form-repeatable');
		host.addGroup();
		const root = host.shadowRoot;
		const first = root.querySelector('[part="content"]').firstElementChild;
		const controls = [...first.querySelectorAll('input, select, textarea')];
		const wrappers = [...root.querySelectorAll('[part="group"]')];
		for (const scope of [native, root]) {
			for (const field of scope.querySelectorAll(
				'input, select, textarea',
			)) {
				if (field.type === 'checkbox' || field.type === 'radio') {
					field.checked = !field.defaultChecked;
				} else if (field.type === 'file') {
					const transfer = new DataTransfer();
					transfer.items.add(
						new File(['An entry'], 'entry.txt', {
							type: 'text/plain',
						}),
					);
					field.files = transfer.files;
				} else if (field.tagName === 'SELECT') {
					field.selectedIndex = 0;
				} else {
					field.value = 'Edited';
				}
				field.dispatchEvent(new Event('input', { bubbles: true }));
			}
		}
		let events = 0;
		host.addEventListener('form-repeatable:added', () => events++);
		host.addEventListener('form-repeatable:removed', () => events++);
		controls[0].focus();
		native.reset();
		form.reset();
		await new Promise((resolve) => setTimeout(resolve, 0));
		const snapshot = (scope) =>
			[...scope.querySelectorAll('input, select, textarea')].map(
				(field) => ({
					value: field.value,
					checked: field.checked ?? null,
					selected: field.options
						? [...field.options].map((option) => option.selected)
						: null,
					files: field.files?.length ?? null,
				}),
			);
		const data = new FormData(form);
		return {
			actual: snapshot(first),
			native: snapshot(native),
			count: host.groupCount,
			sameControls: controls.every(
				(control, index) =>
					first.querySelectorAll('input, select, textarea')[index] ===
					control,
			),
			sameWrappers: wrappers.every(
				(wrapper, index) =>
					root.querySelectorAll('[part="group"]')[index] === wrapper,
			),
			focus: root.activeElement === controls[0],
			events,
			values: {
				entries: data.getAll('entries[]'),
				single: data.getAll('single'),
				fallback: data.getAll('fallback'),
				multiple: data.getAll('multiple'),
				files: data.getAll('files').length,
			},
		};
	});
	expect(result.actual).toEqual(result.native);
	expect(result.count).toBe(2);
	expect(result.sameControls).toBe(true);
	expect(result.sameWrappers).toBe(true);
	expect(result.focus).toBe(true);
	expect(result.events).toBe(0);
	expect(result.values).toEqual({
		entries: ['Original', 'Original'],
		single: ['Default', 'Default'],
		fallback: ['Available', 'Available'],
		multiple: ['First', 'First'],
		files: 0,
	});
});

test('reset clears dirty flags while preserving controls and authored form attributes', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(async () => {
		const native = document.querySelector('#native');
		const form = document.querySelector('#enhanced');
		const host = form.querySelector('form-repeatable');
		const root = host.shadowRoot;
		const content = root.querySelector('[part="content"]');
		const controls = [
			...content.querySelectorAll('input, select, textarea'),
		];
		const reference = [
			...native.querySelectorAll('input, select, textarea'),
		];
		controls[0].setAttribute('form', 'authored-owner');
		const collision = document.createElement('span');
		collision.id = 'form-repeatable-reset';
		root.append(collision);
		const outside = document.createElement('input');
		outside.setAttribute('form', 'form-repeatable-reset-');
		outside.defaultValue = 'Outside default';
		outside.value = 'Keep outside edit';
		root.append(outside);
		for (const fields of [controls, reference]) {
			['reset', 'id', 'remove'].forEach((name, index) => {
				fields[index].name = name;
			});
			for (const field of fields) {
				if (field.options) {
					for (const option of field.options)
						option.selected = !option.defaultSelected;
				} else if (
					field.type === 'checkbox' ||
					field.type === 'radio'
				) {
					field.checked = !field.defaultChecked;
				} else if (field.type !== 'file') {
					field.value = 'Edited';
				}
			}
		}
		controls[0].setAttribute('form', 'authored-owner');
		const attributes = controls.map((control) =>
			control.getAttribute('form'),
		);
		controls[0].focus();
		let moves = 0;
		const observer = new MutationObserver((records) => {
			moves += records.length;
		});
		observer.observe(content, { childList: true, subtree: true });
		HTMLFormElement.prototype.reset.call(native);
		HTMLFormElement.prototype.reset.call(form);
		await new Promise((resolve) => setTimeout(resolve, 0));
		observer.disconnect();
		for (const fields of [controls, reference]) {
			for (const field of fields) {
				if (field.options) {
					for (const option of field.options)
						option.defaultSelected = false;
					field.options[field.options.length - 1].defaultSelected =
						true;
				} else if (
					field.type === 'checkbox' ||
					field.type === 'radio'
				) {
					field.defaultChecked = !field.defaultChecked;
				} else if (field.type !== 'file') {
					field.defaultValue = 'New default';
				}
			}
		}
		const snapshot = (fields) =>
			fields.map((field) => ({
				value: field.value,
				checked: field.checked ?? null,
				selected: field.options
					? [...field.options].map((option) => option.selected)
					: null,
			}));
		return {
			actual: snapshot(controls),
			native: snapshot(reference),
			attributes,
			restoredAttributes: controls.map((control) =>
				control.getAttribute('form'),
			),
			sameControls: controls.every(
				(control, index) =>
					content.querySelectorAll('input, select, textarea')[
						index
					] === control,
			),
			focus: root.activeElement === controls[0],
			forms: root.querySelectorAll('form').length,
			moves,
			outside: outside.value,
		};
	});
	expect(result.actual).toEqual(result.native);
	expect(result.restoredAttributes).toEqual(result.attributes);
	expect(result.sameControls).toBe(true);
	expect(result.focus).toBe(true);
	expect(result.forms).toBe(0);
	expect(result.moves).toBe(0);
	expect(result.outside).toBe('Keep outside edit');
});

test('native reset preserves same-named radio groups with separate form owners', async ({
	page,
}) => {
	const radios = (value, form = '') =>
		`<input aria-label="${value}" type="radio" name="mode" value="${value}" checked ${form}><input aria-label="Other ${value}" type="radio" name="mode" value="Other ${value}" ${form}>`;
	await page.route('**/test/reset-owners', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Reset radio owners</title>
			<script type="module" src="/define.js"></script>
			<form id="outer"></form>
			<div id="references"><form>${radios('A')}</form><form>${radios('B')}</form><form>${radios('Unowned')}</form></div>
			<form-repeatable form="outer"><div>
				<form id="owner-a">${radios('A', 'form="owner-a"')}</form>
				<form id="owner-b">${radios('B')}</form>
				${radios('Unowned', 'form=""')}
			</div></form-repeatable></html>`,
		}),
	);
	await page.goto('/test/reset-owners');
	await expect(page.locator('form-repeatable button.add')).toBeVisible();
	const result = await page.evaluate(async () => {
		const host = document.querySelector('form-repeatable');
		const controls = [...host.shadowRoot.querySelectorAll('input')];
		const reference = [...document.querySelectorAll('#references input')];
		const owners = controls.map((control) => control.form);
		const attributes = controls.map((control) =>
			control.getAttribute('form'),
		);
		for (const fields of [controls, reference]) {
			for (const field of fields) field.checked = !field.defaultChecked;
		}
		for (const form of document.querySelectorAll('#references form'))
			form.reset();
		document.querySelector('#outer').reset();
		await new Promise((resolve) => setTimeout(resolve, 0));
		return {
			actual: controls.map((control) => control.checked),
			native: reference.map((control) => control.checked),
			ownersPreserved: controls.every(
				(control, index) => control.form === owners[index],
			),
			attributes,
			restoredAttributes: controls.map((control) =>
				control.getAttribute('form'),
			),
			values: new FormData(document.querySelector('#outer')).getAll(
				'mode',
			),
			formCount: host.shadowRoot.querySelectorAll('form').length,
		};
	});
	expect(result.actual).toEqual(result.native);
	expect(result.ownersPreserved).toBe(true);
	expect(result.restoredAttributes).toEqual(result.attributes);
	expect(result.values).toEqual(['A', 'B', 'Unowned']);
	expect(result.formCount).toBe(2);
});

test('a canceled native reset preserves edited fields and cached values', async ({
	page,
}) => {
	await mount(page);
	const result = await page.evaluate(async () => {
		const form = document.querySelector('#enhanced');
		const host = form.querySelector('form-repeatable');
		const input = host.shadowRoot.querySelector('input');
		input.value = 'Keep this edit';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		form.addEventListener('reset', (event) => event.preventDefault(), {
			once: true,
		});
		form.reset();
		await new Promise((resolve) => setTimeout(resolve, 0));
		return {
			value: input.value,
			submitted: new FormData(form).getAll('entries[]'),
		};
	});
	expect(result).toEqual({
		value: 'Keep this edit',
		submitted: ['Keep this edit'],
	});
});
