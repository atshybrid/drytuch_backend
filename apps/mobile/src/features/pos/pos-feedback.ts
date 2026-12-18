import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

export type PosFeedbackKind = 'tap' | 'step' | 'success' | 'warn';

/** Light tap — add item, stepper */
export async function posFeedback(kind: PosFeedbackKind): Promise<void> {
  try {
    switch (kind) {
      case 'tap':
        await Haptics.selectionAsync();
        break;
      case 'step':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'success':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'warn':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
    }
  } catch {
    /* native haptics unavailable on some devices */
  }
  if (Platform.OS === 'android') {
    if (kind === 'success') Vibration.vibrate([0, 35, 40, 35]);
    else if (kind === 'step') Vibration.vibrate(14);
    else Vibration.vibrate(8);
  }
}
