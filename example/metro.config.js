const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

// The example consumes the package straight from ../src (no symlink, no publish step).
const root = path.resolve(__dirname, '..');
const pkg = require('../package.json');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** @type {import('@react-native/metro-config').MetroConfig} */
const config = {
  watchFolders: [root],
  resolver: {
    // Never load the parent's node_modules: that would bundle a second copy of React.
    blockList: [new RegExp('^' + escape(path.join(root, 'node_modules')) + '\\/.*$')],
    extraNodeModules: new Proxy(
      {},
      {
        get: (_, name) =>
          name === pkg.name ? root : path.join(__dirname, 'node_modules', String(name)),
      },
    ),
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
