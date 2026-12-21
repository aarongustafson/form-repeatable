export function mount(root) {
	const host = root.querySelector('#command-repeatable');
	const add = root.querySelector('#add-contact');
	const remove = root.querySelector('#remove-added-contact');
	const feedback = root.querySelector('#command-feedback');
	const initial = feedback.textContent;
	const controller = new AbortController();
	const options = { signal: controller.signal };
	let lastAdded;
	const update = () => {
		const focused = remove === remove.ownerDocument.activeElement;
		remove.disabled =
			!lastAdded?.element.isConnected || host.groupCount <= host.min;
		if (focused && remove.disabled) add.focus();
	};
	const report = (message) => {
		feedback.textContent = message.replace('{count}', host.groupCount);
	};
	const registry = (root.ownerDocument ?? root).defaultView.customElements;
	const enable = () => {
		if (!controller.signal.aborted) add.disabled = false;
	};
	if (registry.get('form-repeatable')) enable();
	else registry.whenDefined('form-repeatable').then(enable);
	add.addEventListener(
		'click',
		() => {
			const added = host.addGroup();
			if (added) lastAdded = added;
			update();
			report(
				added
					? feedback.dataset.addedMessage
					: feedback.dataset.blockedMessage,
			);
		},
		options,
	);
	remove.addEventListener(
		'click',
		() => {
			const removed = lastAdded && host.removeGroup(lastAdded.id);
			update();
			report(
				removed
					? feedback.dataset.removedMessage
					: feedback.dataset.removeBlockedMessage,
			);
		},
		options,
	);
	host.addEventListener('form-repeatable:added', update, options);
	host.addEventListener('form-repeatable:removed', update, options);
	return () => {
		controller.abort();
		add.disabled = remove.disabled = true;
		feedback.textContent = initial;
	};
}
