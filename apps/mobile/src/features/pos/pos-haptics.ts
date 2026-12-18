import { posFeedback } from './pos-feedback';

export const NotificationFeedbackType = {
  Success: 'success',
  Warning: 'warning',
  Error: 'error',
} as const;

export const ImpactFeedbackStyle = {
  Light: 'light',
  Medium: 'medium',
  Heavy: 'heavy',
} as const;

export async function selectionAsync(): Promise<void> {
  await posFeedback('tap');
}

export async function impactAsync(_style?: string): Promise<void> {
  await posFeedback('step');
}

export async function notificationAsync(type?: string): Promise<void> {
  if (type === NotificationFeedbackType.Success) await posFeedback('success');
  else if (type === NotificationFeedbackType.Warning) await posFeedback('warn');
  else await posFeedback('tap');
}
