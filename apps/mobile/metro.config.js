// Metro configuration for a pnpm monorepo.
// Expo's default config already handles symlinked workspace packages; we only
// widen the watched folders so edits in packages/* hot-reload, and let Metro
// resolve hoisted dependencies from the repository root.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// Never bundle server-only packages by accident.
config.resolver.blockList = [/(^|\/)apps\/(api|web|admin)\//, /(^|\/)database\//, /(^|\/)packages\/(db|ui)\//];

module.exports = config;
