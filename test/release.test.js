import { execFileSync } from 'node:child_process';
import {
	cpSync,
	mkdtempSync,
	mkdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it, expect } from 'vitest';

it('preserves release scripts and updates both displayed and executed CDN pins', () => {
	const source = join(dirname(fileURLToPath(import.meta.url)), '..');
	const root = mkdtempSync(join(tmpdir(), 'form-repeatable-version-'));
	try {
		mkdirSync(join(root, 'scripts'));
		mkdirSync(join(root, 'demo'));
		cpSync(join(source, 'examples'), join(root, 'examples'), {
			recursive: true,
		});
		for (const file of [
			'index.js',
			'define.js',
			'form-repeatable.js',
			'custom-elements.json',
		]) {
			cpSync(join(source, file), join(root, file));
		}
		symlinkSync(
			join(source, 'node_modules'),
			join(root, 'node_modules'),
			'dir',
		);
		const packageJSON = JSON.parse(
			readFileSync(join(source, 'package.json'), 'utf8'),
		);
		expect(packageJSON.scripts.version).toBe(
			'node scripts/update-demo-versions.js && npm run examples:build -- --stage && git add examples/esm/registration.html',
		);
		expect(packageJSON.scripts.postversion).toBe('git push --follow-tags');
		packageJSON.version = '9.8.7';
		writeFileSync(join(root, 'package.json'), JSON.stringify(packageJSON));
		for (const file of ['update-demo-versions.js', 'build-examples.js']) {
			cpSync(join(source, 'scripts', file), join(root, 'scripts', file));
		}
		execFileSync('git', ['init', '-q'], { cwd: root });
		execFileSync(process.execPath, ['scripts/update-demo-versions.js'], {
			cwd: root,
		});
		execFileSync(
			process.execPath,
			['scripts/build-examples.js', '--stage'],
			{ cwd: root },
		);
		expect(
			readFileSync(join(root, 'demo/esm.html'), 'utf8').match(
				/form-repeatable@9\.8\.7\//g,
			),
		).toHaveLength(2);
		expect(
			readFileSync(join(root, 'examples/catalog.json'), 'utf8'),
		).toContain('form-repeatable@9.8.7/');
		const staged = execFileSync(
			'git',
			['diff', '--cached', '--name-only'],
			{ cwd: root, encoding: 'utf8' },
		);
		for (const file of [
			'demo/index.html',
			'demo/esm.html',
			'demo/unpkg.html',
			'demo/shared-labels.html',
			'demo/styles.css',
			'demo/example-behaviors.js',
			'examples/catalog.json',
		])
			expect(staged.split('\n')).toContain(file);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
