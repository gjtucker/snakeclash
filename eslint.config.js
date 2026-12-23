import tseslint from 'typescript-eslint';

const pure = [
  ...['random', 'sin', 'cos', 'tan', 'atan2', 'atan', 'asin', 'acos', 'exp', 'hypot'].map((p) => ({
    object: 'Math', property: p, message: 'Not identical on every engine: use dmath.ts or the seeded Rng.',
  })),
  { object: 'Date', property: 'now', message: 'The sim has no clock.' },
  { object: 'performance', property: 'now', message: 'The sim has no clock.' },
];

export default tseslint.config(
  { ignores: ['dist', 'artifacts', 'node_modules', '**/*.d.ts'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-constant-condition': ['error', { checkLoops: false }],
      eqeqeq: 'error',
    },
  },
  {
    files: ['packages/sim/src/**/*.ts'],
    rules: {
      'no-restricted-properties': ['error', ...pure],
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'setTimeout', 'setInterval', 'localStorage'],
    },
  },
);
