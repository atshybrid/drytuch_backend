import type { MfgDeskNotifyChannel } from './mfg-desk-notify';

const ART = {
  brand: require('../../assets/gumasta-brand.png'),
  erp: require('../../assets/gumasta-erp-logo.png'),
  hero: require('../../assets/login-hero.png'),
  logo: require('../../assets/gumasta-logo.png'),
} as const;

const CHANNEL_SUBTITLE: Record<MfgDeskNotifyChannel, string> = {
  'mfg-owner-alerts': 'Gumasta · Owner desk',
  'mfg-hr-inbox': 'Gumasta · HR',
  'mfg-biller-desk': 'Gumasta · Biller',
  'mfg-counter-handover': 'Gumasta · Branch manager',
  'mfg-expense-approval': 'Gumasta · Expenses',
};

/** Hero image shown in the notification shade (big picture / attachment). */
export function mfgNotifyHeroImageModule(kind?: string, channel?: MfgDeskNotifyChannel): number {
  const k = kind ?? '';
  if (k.startsWith('hr_')) return ART.hero;
  if (k.startsWith('biller_')) return ART.logo;
  if (k === 'manager_handover') return ART.erp;
  if (k.startsWith('owner_') || k === 'expense_pending') return ART.brand;
  if (channel === 'mfg-hr-inbox') return ART.hero;
  if (channel === 'mfg-biller-desk') return ART.logo;
  if (channel === 'mfg-expense-approval') return ART.brand;
  return ART.erp;
}

export function mfgNotifySubtitle(channel: MfgDeskNotifyChannel): string {
  return CHANNEL_SUBTITLE[channel];
}

/** Short line under title — avoid long “style plan” paragraphs in the shade. */
export function mfgNotifyBodyLine(body: string): string {
  const one = body.replace(/\s+/g, ' ').trim();
  if (one.length <= 120) return one;
  return `${one.slice(0, 117)}…`;
}
