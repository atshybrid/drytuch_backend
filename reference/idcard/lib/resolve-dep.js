const path = require('path');

/** Resolve deps from apps/api (Puppeteer, qrcode, …) when reference/ is loaded outside the API package. */
module.exports = function resolveDep(name) {
  try {
    return require(name);
  } catch {
    return require(
      require.resolve(name, {
        paths: [path.join(__dirname, '../../../apps/api'), path.join(__dirname, '../../..')],
      }),
    );
  }
};
