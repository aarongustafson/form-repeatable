export function mount(root) {
	const host = root.querySelector('#event-repeatable');
	const log = root.querySelector('#event-log');
	const initial = log.textContent;
	const controller = new AbortController();
	const record = (event) => {
		const message = log.dataset.message
			.replace('{event}', event.type)
			.replace('{count}', event.detail.groupCount);
		log.textContent = `[${new Date().toLocaleTimeString()}] ${message}\n${log.textContent}`;
	};
	for (const type of ['form-repeatable:added', 'form-repeatable:removed'])
		host.addEventListener(type, record, { signal: controller.signal });
	return () => {
		controller.abort();
		log.textContent = initial;
	};
}
