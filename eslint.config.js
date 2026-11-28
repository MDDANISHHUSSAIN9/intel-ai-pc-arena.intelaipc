import globals from 'globals';

export default [
  { ignores: ['dist/**'] },
  {
    files: ['src/**/*.js', 'eslint.config.js', 'vite.config.js'],
    rules: {
      'no-dupe-keys': 'error',
      'no-redeclare': 'error',
      'no-undef': 'error',
      'no-unreachable': 'error',
    },
  },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, Chart: 'readonly' },
    },
  },
  {
    files: ['eslint.config.js', 'vite.config.js'],
    languageOptions: { globals: globals.node },
  },
];
