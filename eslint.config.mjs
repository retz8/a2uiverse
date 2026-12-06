import eslint from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.venv/**',
      '**/*.d.ts',
      '**/*.generated.ts',
      '.turbo/**',
      // Working copies of Stellify's fixture catalogs, written by its tests
      'packages/stellify/test/.tmp/**',
      // The apps repo at the registry snapshot's pinned commit, fetched by its build
      'packages/registry-snapshot/.checkout/**',
      // The orchestrator's state: the registry's installed artifacts are vendors' packed code
      '**/.state/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    // Repo tooling run directly by node: not part of any package's build, so it has no
    // tsconfig lib to declare its environment.
    files: ['scripts/**/*.mjs', 'packages/**/scripts/**/*.mjs'],
    languageOptions: {globals: globals.node},
  },
  {
    // A catalog fixture's plain JS, run in the browser by the client that loads it.
    files: ['packages/registry-snapshot/fixtures/**/*.js'],
    languageOptions: {globals: globals.browser},
  },
  {
    files: ['apps/client/**/*.{ts,tsx}', 'packages/shell-catalog/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs['recommended-latest'].rules,
      'react-refresh/only-export-components': ['warn', {allowConstantExport: true}],
    },
  },
);
