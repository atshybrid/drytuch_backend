import type { AuthenticatedUser } from '@gumasta/types';

/** JWT legal entity scope (child company login). */
export function getMfgLegalEntityIdFromUser(user: AuthenticatedUser | null | undefined): string | undefined {
  const id = user?.legalEntityId?.trim();
  return id || undefined;
}
