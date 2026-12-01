import '../define.js';

const commandHost = document.getElementById('command-repeatable');
if (commandHost) {
	const add = document.getElementById('add-contact');
	const remove = document.getElementById('remove-added-contact');
	const feedback = document.getElementById('command-feedback');
	let lastAdded;
	const updateRemove = () => {
		const wasFocused = document.activeElement === remove;
		remove.disabled =
			!lastAdded?.element.isConnected ||
			commandHost.groupCount <= commandHost.min;
		if (wasFocused && remove.disabled) add.focus();
	};
	const report = (message) => {
		feedback.textContent = message.replace(
			'{count}',
			commandHost.groupCount,
		);
	};
	add.disabled = false;
	add.addEventListener('click', () => {
		const added = commandHost.addGroup();
		if (added) lastAdded = added;
		updateRemove();
		report(
			added
				? feedback.dataset.addedMessage
				: feedback.dataset.blockedMessage,
		);
	});
	remove.addEventListener('click', () => {
		const removed = lastAdded && commandHost.removeGroup(lastAdded.id);
		updateRemove();
		report(
			removed
				? feedback.dataset.removedMessage
				: feedback.dataset.removeBlockedMessage,
		);
	});
	commandHost.addEventListener('form-repeatable:added', updateRemove);
	commandHost.addEventListener('form-repeatable:removed', updateRemove);
}

const applyLabels = document.getElementById('apply-shared-labels');
if (applyLabels) {
	const script = document.getElementById('shared-label-config');
	const style = document.getElementById('shared-label-style');
	const feedback = document.getElementById('shared-label-feedback');
	applyLabels.disabled = false;
	applyLabels.addEventListener('click', () => {
		script.textContent = JSON.stringify(
			style.value === 'invalid'
				? { 'add-label': 42 }
				: {
						'add-label':
							style.value === 'short'
								? 'Ajouter'
								: 'Ajouter une entrée',
						'remove-label': 'Retirer',
						'remove-aria-label': '{group} : {label}',
					},
		);
		const results = [...document.querySelectorAll('form-repeatable')].map(
			(element) => element.refreshLabels(),
		);
		feedback.textContent = results.every(Boolean)
			? feedback.dataset.successMessage
			: feedback.dataset.failureMessage;
	});
}
