const base = require('./base.js');

/** @type {import("eslint").Linter.Config[]} */
module.exports = [...base, require('eslint-config-next')];
