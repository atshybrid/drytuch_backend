import type { Prisma } from '@gumasta/database';

/** CRM partner.custom_profile — links B2B customer to identity.legal_entities (child GST unit). */
export function parseLinkedLegalEntityId(customProfile: unknown): string | null {
  if (!customProfile || typeof customProfile !== 'object') return null;
  const id = (customProfile as Record<string, unknown>).linkedLegalEntityId;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export function isGroupInternalCustomerProfile(customProfile: unknown): boolean {
  return Boolean(parseLinkedLegalEntityId(customProfile));
}

export function mergeLinkedLegalEntityProfile(
  existing: unknown,
  legalEntityId: string,
): Prisma.InputJsonValue {
  const root =
    existing && typeof existing === 'object'
      ? { ...(existing as Record<string, unknown>) }
      : {};
  root.linkedLegalEntityId = legalEntityId;
  root.mfgInternalCustomer = true;
  return root as Prisma.InputJsonValue;
}

/** Stable placeholder mobile — unique per legal entity, not used for OTP. */
export function internalCustomerPlaceholderMobile(legalEntityId: string): string {
  const hex = legalEntityId.replace(/-/g, '');
  const tail = hex.slice(-8);
  return `99${tail}`.slice(0, 10).padEnd(10, '0');
}
