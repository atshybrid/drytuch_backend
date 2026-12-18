import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type * as NotificationsTypes from 'expo-notifications';
import type { MfgDeskNotifyChannel, MfgDeskNotifyData } from './mfg-desk-notify';
import { resolveMfgNotifyImageFile } from './mfg-desk-notification-image';
import {
  mfgNotifyBodyLine,
  mfgNotifyHeroImageModule,
  mfgNotifySubtitle,
} from './mfg-desk-notification-visuals';

const CHANNEL_LABELS: Record<MfgDeskNotifyChannel, string> = {
  'mfg-owner-alerts': 'Owner alerts',
  'mfg-hr-inbox': 'HR inbox',
  'mfg-biller-desk': 'Biller desk',
  'mfg-counter-handover': 'Counter handovers',
  'mfg-expense-approval': 'Branch expenses',
};

type NotifeeApi = typeof import('@notifee/react-native');

function loadNotifee(): NotifeeApi | null {
  if (Constants.appOwnership === 'expo') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@notifee/react-native') as NotifeeApi;
  } catch {
    return null;
  }
}

function loadExpoNotifications(): typeof NotificationsTypes | null {
  if (Constants.appOwnership === 'expo') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as typeof NotificationsTypes;
  } catch {
    return null;
  }
}

let channelsReady = false;

export async function ensureMfgNotifeeChannels(): Promise<void> {
  const notifee = loadNotifee();
  if (!notifee || channelsReady) return;
  for (const [id, name] of Object.entries(CHANNEL_LABELS) as Array<[MfgDeskNotifyChannel, string]>) {
    await notifee.default.createChannel({
      id,
      name,
      importance: notifee.AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
    });
  }
  channelsReady = true;
}

export type DisplayMfgRichNotificationInput = {
  channel: MfgDeskNotifyChannel;
  title: string;
  body: string;
  data: MfgDeskNotifyData;
  kind?: string;
};

async function displayViaExpo(input: DisplayMfgRichNotificationInput): Promise<void> {
  const Notifications = loadExpoNotifications();
  if (!Notifications) return;

  const subtitle = mfgNotifySubtitle(input.channel);
  const body = mfgNotifyBodyLine(input.body);
  const heroModule = mfgNotifyHeroImageModule(input.kind, input.channel);
  const imageFile = await resolveMfgNotifyImageFile(heroModule);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: input.title,
      subtitle,
      body,
      sound: true,
      color: '#1E3D2B',
      ...(Platform.OS === 'android' ? { channelId: input.channel } : {}),
      ...(Platform.OS === 'ios' && imageFile
        ? { attachments: [{ url: imageFile, thumbnailHidden: false }] }
        : {}),
      data: input.data as unknown as Record<string, unknown>,
    },
    trigger: null,
  });
}

export async function displayMfgRichNotification(input: DisplayMfgRichNotificationInput): Promise<void> {
  const notifee = loadNotifee();
  if (!notifee) {
    await displayViaExpo(input);
    return;
  }

  try {
    await ensureMfgNotifeeChannels();

    const subtitle = mfgNotifySubtitle(input.channel);
    const body = mfgNotifyBodyLine(input.body);
    const heroModule = mfgNotifyHeroImageModule(input.kind, input.channel);
    const imageFile = await resolveMfgNotifyImageFile(heroModule);

    const data: Record<string, string> = {
      mfgDesk: '1',
      route: JSON.stringify(input.data.route),
      ...(input.data.kind ? { kind: input.data.kind } : {}),
    };

    if (Platform.OS === 'android') {
      await notifee.default.displayNotification({
        title: input.title,
        subtitle,
        body,
        data,
        android: {
          channelId: input.channel,
          smallIcon: 'notification_icon',
          color: '#1E3D2B',
          pressAction: { id: 'default' },
          ...(imageFile
            ? {
                largeIcon: imageFile,
                style: {
                  type: notifee.AndroidStyle.BIGPICTURE,
                  picture: imageFile,
                  title: input.title,
                  summary: body,
                },
              }
            : {}),
        },
      });
      return;
    }

    await notifee.default.displayNotification({
      title: input.title,
      subtitle,
      body,
      data,
      ios: {
        foregroundPresentationOptions: {
          banner: true,
          sound: true,
          badge: true,
          list: true,
        },
        ...(imageFile
          ? {
              attachments: [
                {
                  url: imageFile,
                  thumbnailHidden: false,
                },
              ],
            }
          : {}),
      },
    });
  } catch {
    await displayViaExpo(input);
  }
}

function parseNotifyData(raw: Record<string, unknown>): MfgDeskNotifyData | null {
  if (raw.mfgDesk !== '1') return null;
  let route: MfgDeskNotifyData['route'];
  if (typeof raw.route === 'string') {
    try {
      route = JSON.parse(raw.route) as MfgDeskNotifyData['route'];
    } catch {
      return null;
    }
  } else if (raw.route && typeof raw.route === 'object') {
    route = raw.route as MfgDeskNotifyData['route'];
  } else {
    return null;
  }
  return {
    mfgDesk: '1',
    route,
    kind: typeof raw.kind === 'string' ? raw.kind : undefined,
  };
}

/** Wire notification tap → deep link payload. */
export function subscribeMfgNotifeePress(onData: (data: MfgDeskNotifyData) => void): () => void {
  const notifee = loadNotifee();
  const unsubs: Array<() => void> = [];

  if (notifee) {
    unsubs.push(
      notifee.default.onForegroundEvent(({ type, detail }) => {
        if (type !== notifee.EventType.PRESS && type !== notifee.EventType.ACTION_PRESS) return;
        const raw = detail.notification?.data as Record<string, string> | undefined;
        if (!raw) return;
        const parsed = parseNotifyData(raw as Record<string, unknown>);
        if (parsed) onData(parsed);
      }),
    );
  }

  const Notifications = loadExpoNotifications();
  if (Notifications) {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const raw = response.notification.request.content.data;
      if (!raw || typeof raw !== 'object') return;
      if ((raw as Record<string, unknown>).mfgDesk !== '1') return;
      const parsed = parseNotifyData(raw as Record<string, unknown>);
      if (parsed) onData(parsed);
    });
    unsubs.push(() => sub.remove());
  }

  return () => {
    for (const u of unsubs) u();
  };
}

export async function readInitialMfgNotifeePress(): Promise<MfgDeskNotifyData | null> {
  const notifee = loadNotifee();
  if (notifee) {
    try {
      const initial = await notifee.default.getInitialNotification();
      const raw = initial?.notification?.data as Record<string, string> | undefined;
      if (raw) {
        const parsed = parseNotifyData(raw as Record<string, unknown>);
        if (parsed) return parsed;
      }
    } catch {
      /* native module not linked yet */
    }
  }

  const Notifications = loadExpoNotifications();
  if (Notifications) {
    const last = await Notifications.getLastNotificationResponseAsync();
    const raw = last?.notification.request.content.data;
    if (raw && typeof raw === 'object' && (raw as Record<string, unknown>).mfgDesk === '1') {
      return parseNotifyData(raw as Record<string, unknown>);
    }
  }

  return null;
}
