const { withAndroidManifest } = require('expo/config-plugins');

const BLUETOOTH_PERMISSIONS = [
  { $: { 'android:name': 'android.permission.BLUETOOTH', 'android:maxSdkVersion': '30' } },
  { $: { 'android:name': 'android.permission.BLUETOOTH_ADMIN', 'android:maxSdkVersion': '30' } },
  { $: { 'android:name': 'android.permission.BLUETOOTH_CONNECT' } },
  {
    $: {
      'android:name': 'android.permission.BLUETOOTH_SCAN',
      'android:usesPermissionFlags': 'neverForLocation',
    },
  },
  {
    $: {
      'android:name': 'android.permission.ACCESS_FINE_LOCATION',
      'android:maxSdkVersion': '30',
    },
  },
];

function ensurePermission(manifest, perm) {
  const name = perm.$['android:name'];
  const existing = manifest['uses-permission'] ?? [];
  const has = existing.some((p) => p.$?.['android:name'] === name);
  if (!has) existing.push(perm);
  manifest['uses-permission'] = existing;
}

function withBluetoothPermissions(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    for (const perm of BLUETOOTH_PERMISSIONS) {
      ensurePermission(manifest, perm);
    }
    const application = manifest.application?.[0];
    if (application?.$) {
      application.$['android:usesCleartextTraffic'] = 'true';
    }
    return cfg;
  });
}

module.exports = withBluetoothPermissions;
