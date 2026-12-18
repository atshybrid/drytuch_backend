const { withProjectBuildGradle } = require('expo/config-plugins');

const NOTIFEE_MAVEN_MARKER = '@notifee/react-native/android/libs';

function withNotifeeMaven(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.contents.includes(NOTIFEE_MAVEN_MARKER)) {
      return cfg;
    }
    const snippet = `
        // @notifee/react-native — app.notifee:core is vendored under node_modules, not Maven Central
        maven {
            url(new File(rootDir, "../node_modules/@notifee/react-native/android/libs"))
        }`;
    cfg.modResults.contents = cfg.modResults.contents.replace(
      /maven \{ url 'https:\/\/www\.jitpack\.io' \}/,
      `maven { url 'https://www.jitpack.io' }${snippet}`,
    );
    return cfg;
  });
}

module.exports = withNotifeeMaven;
