const base = require('./base.js');

/** @type {import("eslint").Linter.Config[]} */
module.exports = [
  ...base,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
];
