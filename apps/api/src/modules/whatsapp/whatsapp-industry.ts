import type { WhatsAppTemplateKey } from './whatsapp.templates';
import {
  salonTemplateKeys,
  storeTemplateKeys,
  workspaceTemplateKeys,
  platformTemplateKeys,
} from './whatsapp.templates';

export type WhatsAppIndustrySlug =
  | 'ECOMMERCE'
  | 'SPA_SALON'
  | 'WORKSPACE_RENT'
  | 'MANUFACTURING'
  | 'CAFE_OFFICE'
  | 'AUTH'
  | 'ALL';

const MANUFACTURING_KEYS: WhatsAppTemplateKey[] = ['mobile_otp', 'account_ready'];
const CAFE_KEYS: WhatsAppTemplateKey[] = ['mobile_otp', 'account_ready'];

export function templateKeysForIndustry(slug: string): WhatsAppTemplateKey[] {
  const code = slug.toUpperCase();
  if (code === 'ALL') {
    return [
      ...new Set([
        ...platformTemplateKeys(),
        ...storeTemplateKeys(),
        ...salonTemplateKeys(),
        ...workspaceTemplateKeys(),
      ]),
    ];
  }
  if (code === 'AUTH' || code === 'PLATFORM') return platformTemplateKeys();
  if (code === 'ECOMMERCE') return [...storeTemplateKeys(), ...platformTemplateKeys()];
  if (code === 'SPA_SALON' || code === 'SALON') return [...salonTemplateKeys(), ...platformTemplateKeys()];
  if (code === 'WORKSPACE_RENT' || code === 'WORKSPACE') {
    return [...workspaceTemplateKeys(), ...platformTemplateKeys()];
  }
  if (code === 'MANUFACTURING') return MANUFACTURING_KEYS;
  if (code === 'CAFE_OFFICE' || code === 'CAFE') return CAFE_KEYS;
  return platformTemplateKeys();
}

export const WHATSAPP_INDUSTRY_OPTIONS: { code: WhatsAppIndustrySlug; label: string }[] = [
  { code: 'ALL', label: 'All industries' },
  { code: 'AUTH', label: 'Platform login / OTP' },
  { code: 'ECOMMERCE', label: 'Ecommerce store' },
  { code: 'SPA_SALON', label: 'Salon & spa' },
  { code: 'WORKSPACE_RENT', label: 'Workspace rent' },
  { code: 'MANUFACTURING', label: 'Manufacturing ERP' },
  { code: 'CAFE_OFFICE', label: 'Cafe' },
];
