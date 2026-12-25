const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, '..');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

// Watch the shared pure-TypeScript engine, shared UI helpers, and bundled database JSON.
config.watchFolders = [
  ...(config.watchFolders || []),
  path.resolve(repoRoot, 'src/engine'),
  path.resolve(repoRoot, 'src/ui'),
  path.resolve(repoRoot, 'public/databases'),
];

// Always resolve packages from the mobile app's node_modules so React/Zod are never duplicated.
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  zod: path.resolve(projectRoot, 'node_modules/zod'),
};

module.exports = config;
