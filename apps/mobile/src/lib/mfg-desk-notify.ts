import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type * as NotificationsTypes from 'expo-notifications';
import { ensureCafeNotificationPermission, setupCafeNotifications } from './cafe-notifications';
import { markMfgNotifyDedupe, shouldSkipMfgNotifyDedupe } from './mfg-notification-dedupe';
import { displayMfgRichNotification } from './mfg-notifee-desk';
import { mfgNotifyBodyLine } from './mfg-desk-notification-visuals';

export type MfgDeskNotifyChannel =
  | 'mfg-owner-alerts'
  | 'mfg-hr-inbox'
  | 'mfg-biller-desk'
  | 'mfg-counter-handover'
  | 'mfg-expense-approval';

export type MfgDeskNotifyRoute =
  | { target: 'BranchTabs'; tab?: string }
  | { target: 'HrInbox' }
  | { target: 'BranchCounterHandover' }
  | { target: 'BranchExpenses' }
  | { target: 'OwnerStockRequests' }
  | { target: 'OwnerInterCompanyPo' }
  | { target: 'BranchStockInbound' };

export type MfgDeskNotifyData = {
  mfgDesk: '1';
  route: MfgDeskNotifyRoute;
  kind?: string;
};

const CHANNEL_LABELS: Record<MfgDeskNotifyChannel, string> = {
  'mfg-owner-alerts': 'Owner alerts',
  'mfg-hr-inbox': 'HR inbox',
  'mfg-biller-desk': 'Biller desk',
  'mfg-counter-handover': 'Counter handovers',
  'mfg-expense-approval': 'Branch expenses',
};

function notificationsSupported(): boolean {
  return Constants.appOwnership !== 'expo';
}

function loadNotifications(): typeof NotificationsTypes | null {
  if (!notificationsSupported()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof NotificationsTypes;
}

async function ensureChannel(channel: MfgDeskNotifyChannel): Promise<void> {
  const Notifications = loadNotifications();
  if (!Notifications || Platform.OS !== 'android') return;
  setupCafeNotifications();
  await Notifications.setNotificationChannelAsync(channel, {
    name: CHANNEL_LABELS[channel],
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 200, 100, 200],
  });
}

export type NotifyMfgDeskAlertInput = {
  userId: string;
  channel: MfgDeskNotifyChannel;
  title: string;
  body: string;
  route: MfgDeskNotifyRoute;
  kind?: string;
  dedupeKey: string;
  fingerprint: string;
};

/** Local manufacturing desk alert — image banner + short copy + deep-link payload. */
export async function notifyMfgDeskAlert(input: NotifyMfgDeskAlertInput): Promise<void> {
  if (!input.userId || !notificationsSupported()) return;

  if (await shouldSkipMfgNotifyDedupe(input.userId, input.dedupeKey, input.fingerprint)) {
    return;
  }

  setupCafeNotifications();
  const granted = await ensureCafeNotificationPermission();
  if (!granted) return;

  await ensureChannel(input.channel);

  const data: MfgDeskNotifyData = {
    mfgDesk: '1',
    route: input.route,
    ...(input.kind ? { kind: input.kind } : {}),
  };

  const title = input.title.trim();
  const body = mfgNotifyBodyLine(input.body);

  try {
    await displayMfgRichNotification({
      channel: input.channel,
      title,
      body,
      data,
      kind: input.kind,
    });

    await markMfgNotifyDedupe(input.userId, input.dedupeKey, input.fingerprint);
  } catch {
    /* permission denied or simulator */
  }
}
