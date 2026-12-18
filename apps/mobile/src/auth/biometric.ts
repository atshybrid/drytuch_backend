import * as LocalAuthentication from 'expo-local-authentication';

export async function getBiometricSupport() {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const face =
    types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ||
    types.includes(LocalAuthentication.AuthenticationType.IRIS);
  const biometryType = face ? 'facial' : 'fingerprint';
  return { hasHardware, enrolled, available: hasHardware && enrolled, types, biometryType };
}

export async function promptBiometric(reason = 'Unlock Gumasta ERP') {
  const { available } = await getBiometricSupport();
  if (!available) return { success: false as const, error: 'unavailable' };
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    cancelLabel: 'Use MPIN',
    disableDeviceFallback: false,
  });
  return { success: result.success, error: result.success ? undefined : 'cancelled' };
}
