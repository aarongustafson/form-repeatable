export function mount(root) {
	const apply = root.querySelector('#apply-shared-labels');
	const style = root.querySelector('#shared-label-style');
	const feedback = root.querySelector('#shared-label-feedback');
	const script = root.ownerDocument.getElementById('shared-label-config');
	const initial = feedback.textContent;
	const controller = new AbortController();
	apply.disabled = false;
	apply.addEventListener(
		'click',
		() => {
			const selected = style.selectedOptions[0];
			script.textContent = JSON.stringify(
				style.value === 'invalid'
					? { 'add-label': 42 }
					: {
							'add-label': selected.dataset.addLabel,
							'remove-label': style.dataset.removeLabel,
							'remove-aria-label': style.dataset.removeAriaLabel,
						},
			);
			const results = [...root.querySelectorAll('form-repeatable')].map(
				(host) => host.refreshLabels(),
			);
			feedback.textContent = results.every(Boolean)
				? feedback.dataset.successMessage
				: feedback.dataset.failureMessage;
		},
		{ signal: controller.signal },
	);
	return () => {
		controller.abort();
		apply.disabled = true;
		feedback.textContent = initial;
	};
}
