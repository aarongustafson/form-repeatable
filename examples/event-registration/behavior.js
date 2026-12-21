export function mount(root) {
	const form = root.querySelector('#combined-form');
	const output = root.querySelector('#combined-output');
	const host = form.querySelector('form-repeatable');
	const initial = [...output.childNodes];
	const controller = new AbortController();
	const options = { signal: controller.signal };
	let reset;
	const display = () => {
		const data = Object.create(null);
		for (const [key, value] of new FormData(form)) {
			const name = key.endsWith('[]') ? key.slice(0, -2) : key;
			if (key.endsWith('[]')) (data[name] ??= []).push(value);
			else if (!Object.hasOwn(data, name)) data[name] = value;
			else data[name] = [data[name]].flat().concat(value);
		}
		const heading = output.ownerDocument.createElement('h4');
		heading.textContent = output.dataset.heading;
		const contents = output.ownerDocument.createElement('pre');
		contents.textContent = JSON.stringify(data, null, 2);
		output.replaceChildren(heading, contents);
	};
	form.addEventListener(
		'submit',
		(event) => {
			event.preventDefault();
			clearTimeout(reset);
			display();
		},
		options,
	);
	form.addEventListener(
		'reset',
		() => {
			clearTimeout(reset);
			reset = setTimeout(display, 0);
		},
		options,
	);
	host.addEventListener('form-repeatable:added', display, options);
	host.addEventListener('form-repeatable:removed', display, options);
	display();
	return () => {
		clearTimeout(reset);
		controller.abort();
		output.replaceChildren(...initial);
	};
}
