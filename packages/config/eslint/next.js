const base = require('./base.js');
const path = require('node:path');
const { FlatCompat } = require('@eslint/eslintrc');

const compat = new FlatCompat({
  baseDirectory: path.join(__dirname, '..', '..'),
});

/** @type {import("eslint").Linter.Config[]} */
module.exports = [
  ...base,
  ...compat.extends('next/core-web-vitals'),
  {
    files: ['apps/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'warn',
        {
          selector: 'Literal[value=/text-(green|red|blue|yellow)-/]',
          message: 'Use EDS semantic tokens (text-success, text-destructive, text-primary, etc.)',
        },
      ],
    },
  },
];
