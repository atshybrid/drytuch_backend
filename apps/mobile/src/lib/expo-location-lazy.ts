/** Load expo-location only when needed (avoids native crash if APK predates the plugin). */
export async function loadExpoLocation() {
  return import('expo-location');
}
