import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type * as NotificationsTypes from 'expo-notifications';

let configured = false;

/** Remote/local push APIs are limited in Expo Go; skip loading the native module. */
function notificationsSupported(): boolean {
  return Constants.appOwnership !== 'expo';
}

function loadNotifications(): typeof NotificationsTypes | null {
  if (!notificationsSupported()) return null;
  // Deferred require — avoids Expo Go warnings from eager expo-notifications init.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof NotificationsTypes;
}

export function setupCafeNotifications() {
  if (!notificationsSupported() || configured) return;
  const Notifications = loadNotifications();
  if (!Notifications) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureCafeNotificationPermission(): Promise<boolean> {
  const Notifications = loadNotifications();
  if (!Notifications) return false;
  setupCafeNotifications();
  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('cafe-orders', {
      name: 'Cafe orders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 120, 250],
    });
    await Notifications.setNotificationChannelAsync('cafe-settlements', {
      name: 'Counter settlements',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync('cafe-face', {
      name: 'Face enrollment',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 200, 100, 200],
    });
  }
  return status === 'granted';
}

export async function notifyCafeFaceEnrollment(title: string, body: string): Promise<void> {
  const Notifications = loadNotifications();
  if (!Notifications) return;
  setupCafeNotifications();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        ...(Platform.OS === 'android' ? { channelId: 'cafe-face' } : {}),
      },
      trigger: null,
    });
  } catch {
    // permission denied or simulator
  }
}

export async function notifyCafeSettlement(title: string, body: string): Promise<void> {
  const Notifications = loadNotifications();
  if (!Notifications) return;
  setupCafeNotifications();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        ...(Platform.OS === 'android' ? { channelId: 'cafe-settlements' } : {}),
      },
      trigger: null,
    });
  } catch {
    // permission denied or simulator
  }
}

export async function notifyCafeOrder(title: string, body: string): Promise<void> {
  const Notifications = loadNotifications();
  if (!Notifications) return;
  setupCafeNotifications();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        ...(Platform.OS === 'android' ? { channelId: 'cafe-orders' } : {}),
      },
      trigger: null,
    });
  } catch {
    // permission denied or simulator
  }
}
