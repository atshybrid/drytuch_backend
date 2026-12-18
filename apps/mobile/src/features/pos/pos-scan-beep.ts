import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

let scanSound: Audio.Sound | null = null;
let loading: Promise<Audio.Sound | null> | null = null;

async function loadScanSound(): Promise<Audio.Sound | null> {
  if (scanSound) return scanSound;
  if (loading) return loading;
  loading = (async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
      const { sound } = await Audio.Sound.createAsync(
        require('../../../assets/sounds/scan-beep.wav'),
        { volume: 1.0, shouldPlay: false },
      );
      scanSound = sound;
      return sound;
    } catch {
      return null;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** Loud register-style beep — one per accepted scan. */
export async function playPosScanBeep(): Promise<void> {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  } catch {
    /* no haptics */
  }
  if (Platform.OS === 'android') {
    Vibration.vibrate([0, 90, 45, 110]);
  }
  try {
    const sound = await loadScanSound();
    if (!sound) return;
    await sound.setPositionAsync(0);
    await sound.playAsync();
  } catch {
    /* audio unavailable */
  }
}

export async function playPosScanErrorBeep(): Promise<void> {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch {
    /* */
  }
  if (Platform.OS === 'android') {
    Vibration.vibrate([0, 40, 30, 40, 30, 40]);
  }
}
