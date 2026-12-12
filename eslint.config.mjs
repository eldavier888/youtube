// ESLint flat config (ESLint 9+). Self-contained: no plugins or extra packages needed,
// so `npx eslint .` works without installing anything.
// Scope: rules that catch real bugs. Style rules are deliberately left out - the codebase
// mixes styles and reformatting it would bury real findings.

export default [
	{
		ignores: [
			'node_modules/**',
			'build/**',
			'_locales/**',
			'**/*.min.js',
			'tests/**'
		]
	},
	{
		files: ['**/*.js'],
		languageOptions: {
			ecmaVersion: 2023,
			sourceType: 'script'
		},
		linterOptions: {
			reportUnusedDisableDirectives: 'warn'
		},
		rules: {
			// definite bugs
			'no-dupe-keys': 'error',
			'no-duplicate-case': 'error',
			'no-dupe-else-if': 'error',
			'no-dupe-args': 'error',
			'no-const-assign': 'error',
			'no-func-assign': 'error',
			'no-unreachable': 'error',
			'no-unsafe-finally': 'error',
			'no-unsafe-negation': 'error',
			'no-unsafe-optional-chaining': 'error',
			'valid-typeof': 'error',
			'use-isnan': 'error',
			'no-compare-neg-zero': 'error',
			'no-self-assign': 'error',
			'no-self-compare': 'error',
			'no-loss-of-precision': 'error',
			'no-constant-binary-expression': 'error',
			'no-sparse-arrays': 'error',
			'no-unmodified-loop-condition': 'error',
			'getter-return': 'error',
			'no-setter-return': 'error',
			'no-async-promise-executor': 'error',
			'for-direction': 'error',
			// legal but confusing (the codebase reuses `var` names a lot) - visible, not blocking
			'no-redeclare': 'warn'
		}
	}
];
