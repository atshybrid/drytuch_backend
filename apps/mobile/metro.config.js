const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

if (process.env.NODE_ENV !== 'production') {
  try {
    const FilteredMetroReporter = require('./scripts/metro-reporter.cjs');
    config.reporter = new FilteredMetroReporter(process.stdout);
  } catch {
    // optional — default reporter if metro path changes
  }
}

config.watchFolders = [workspaceRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// pnpm nests deps inside .pnpm/.../node_modules — hierarchical lookup must stay ON
config.resolver.disableHierarchicalLookup = false;
config.resolver.unstable_enableSymlinks = true;

// Force-resolve packages that pnpm keeps only as siblings of expo-modules-core
function pkgDir(name) {
  const searchRoots = [
    projectRoot,
    workspaceRoot,
    path.join(projectRoot, 'node_modules', 'socket.io-client'),
  ];
  for (const root of searchRoots) {
    try {
      return path.dirname(require.resolve(`${name}/package.json`, { paths: [root] }));
    } catch {
      // try next root
    }
  }
  return null;
}

const forced = [
  'invariant',
  'expo-modules-core',
  'expo-file-system',
  'expo-print',
  'expo-sharing',
  'expo-location',
  'expo-av',
  'expo-video',
  '@gumasta/thermal-print',
  'react-native-paper',
  'react-native-qrcode-svg',
  'react-native-svg',
  'react-native-vision-camera',
  '@react-native-ml-kit/text-recognition',
  'react',
  'react-native',
  'socket.io-client',
  'engine.io-client',
  'socket.io-parser',
  '@socket.io/component-emitter',
];
const extraNodeModules = {};
for (const name of forced) {
  const dir = pkgDir(name);
  if (dir) extraNodeModules[name] = dir;
}

// Pin socket.io-client to the mobile app's install (pnpm symlink → .pnpm store).
try {
  const socketIoRoot = path.dirname(
    require.resolve('socket.io-client/package.json', { paths: [projectRoot] }),
  );
  extraNodeModules['socket.io-client'] = socketIoRoot;
  const sioPeers = path.join(socketIoRoot, '..');
  for (const peer of ['engine.io-client', 'socket.io-parser']) {
    try {
      extraNodeModules[peer] = path.dirname(
        require.resolve(`${peer}/package.json`, { paths: [sioPeers, projectRoot] }),
      );
    } catch {
      // optional peer
    }
  }
  try {
    extraNodeModules['@socket.io/component-emitter'] = path.dirname(
      require.resolve('@socket.io/component-emitter/package.json', {
        paths: [sioPeers, projectRoot],
      }),
    );
  } catch {
    // optional
  }
} catch (e) {
  console.warn('[metro] socket.io-client not found — run pnpm install at repo root', e.message);
}

config.resolver.extraNodeModules = extraNodeModules;

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'debug') {
    try {
      const debugRoot = path.dirname(
        require.resolve('debug/package.json', { paths: [projectRoot, workspaceRoot] }),
      );
      return { filePath: path.join(debugRoot, 'src/browser.js'), type: 'sourceFile' };
    } catch {
      // fall through
    }
  }

  const forcedDir = extraNodeModules[moduleName];
  if (forcedDir) {
    try {
      return {
        filePath: require.resolve(moduleName, { paths: [forcedDir, projectRoot] }),
        type: 'sourceFile',
      };
    } catch {
      // fall through
    }
  }
  if (defaultResolve) {
    return defaultResolve(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
