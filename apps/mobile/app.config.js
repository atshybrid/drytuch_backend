const fs = require('fs');
const path = require('path');

/** Load .env files; never override EXPO_PUBLIC_* already set (release build script). */
function loadEnvFile(fileName) {
  const envPath = path.join(__dirname, fileName);
  if (!fs.existsSync(envPath)) return {};
  const vars = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
    if (key.startsWith('EXPO_PUBLIC_') && !process.env[key]) {
      process.env[key] = value;
    }
  }
  return vars;
}

function loadMobileEnv() {
  const vars = { ...loadEnvFile('.env') };
  const release =
    process.env.NODE_ENV === 'production' || process.env.EXPO_PUBLIC_RELEASE_BUILD === '1';
  if (release) {
    Object.assign(vars, loadEnvFile('.env.production.local'));
    vars.EXPO_PUBLIC_API_USE_LAN = 'false';
    vars.EXPO_PUBLIC_ANDROID_ADB_REVERSE = 'false';
    if (!vars.EXPO_PUBLIC_API_HOST && !process.env.EXPO_PUBLIC_API_HOST) {
      vars.EXPO_PUBLIC_API_HOST = 'api.gumasta.amoghnya.in';
    }
    if (!vars.EXPO_PUBLIC_API_HTTPS && !process.env.EXPO_PUBLIC_API_HTTPS) {
      vars.EXPO_PUBLIC_API_HTTPS = 'true';
    }
  }
  return vars;
}

const env = loadMobileEnv();
const appJson = require('./app.json');

function resolvedApiHost() {
  return (
    process.env.EXPO_PUBLIC_API_HOST ||
    env.EXPO_PUBLIC_API_HOST ||
    'api.gumasta.amoghnya.in'
  );
}

function resolvedApiHttps(host) {
  if (host.includes('gumasta.amoghnya.in')) return true;
  return process.env.EXPO_PUBLIC_API_HTTPS === 'true' || env.EXPO_PUBLIC_API_HTTPS === 'true';
}

module.exports = () => {
  const apiHost = resolvedApiHost();
  return {
  expo: {
    ...appJson.expo,
    extra: {
      ...(appJson.expo.extra ?? {}),
      releaseBuild:
        process.env.NODE_ENV === 'production' || process.env.EXPO_PUBLIC_RELEASE_BUILD === '1',
      apiHost,
      apiHttps: resolvedApiHttps(apiHost),
      apiUseLan:
        process.env.NODE_ENV === 'production' || process.env.EXPO_PUBLIC_RELEASE_BUILD === '1'
          ? false
          : env.EXPO_PUBLIC_API_USE_LAN === 'true' ||
            process.env.EXPO_PUBLIC_API_USE_LAN === 'true',
      androidAdbReverse:
        process.env.NODE_ENV === 'production' || process.env.EXPO_PUBLIC_RELEASE_BUILD === '1'
          ? false
          : env.EXPO_PUBLIC_ANDROID_ADB_REVERSE === 'true' ||
            process.env.EXPO_PUBLIC_ANDROID_ADB_REVERSE === 'true',
    },
  },
};
};
