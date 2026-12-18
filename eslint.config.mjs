import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Enforce architectural boundary: axe-core and jsdom are strictly forbidden in src/
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'axe-core',
              message: 'axe-core is only allowed in bench/ as an independent cross-check.',
            },
            {
              name: 'jsdom',
              message: 'jsdom is only allowed in bench/ — src/engine must use parse5.',
            },
          ],
        },
      ],
    },
  },
  {
    // Enforce pure-engine boundary: src/engine must have zero I/O or infra/services imports
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: ['@/infra/*', '@/services/*', '@/app/*'],
          paths: [
            { name: 'fs', message: 'src/engine must be pure TypeScript with no I/O.' },
            { name: 'node:fs', message: 'src/engine must be pure TypeScript with no I/O.' },
            { name: 'http', message: 'src/engine must be pure TypeScript with no I/O.' },
            { name: 'https', message: 'src/engine must be pure TypeScript with no I/O.' },
            { name: 'axe-core', message: 'axe-core is forbidden inside src/.' },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
