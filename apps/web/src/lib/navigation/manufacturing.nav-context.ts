import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import type { MfgNavScope } from './manufacturing.nav-types';

type LegalEntityRow = { id: string; legalName: string; isPrimary: boolean };

/** Derive nav scope from org legal entities (child company = locked non-primary entity). */
export function resolveMfgNavScope(
  legalEntities: LegalEntityRow[] | undefined,
  pathname?: string,
): MfgNavScope {
  const onChildDeskRoute = Boolean(pathname?.startsWith('/manufacturing/trade/child'));
  const scopedId = getMfgLegalEntityId();
  const locked = isMfgLegalEntityScopeLocked();

  if (locked && scopedId && legalEntities?.length) {
    const entity = legalEntities.find((e) => e.id === scopedId);
    if (entity && !entity.isPrimary) {
      return { childCompanyDesk: true, legalEntityName: entity.legalName };
    }
  }

  if (onChildDeskRoute) {
    const entity =
      scopedId && legalEntities?.length
        ? legalEntities.find((e) => e.id === scopedId && !e.isPrimary)
        : legalEntities?.find((e) => !e.isPrimary);
    return {
      childCompanyDesk: true,
      legalEntityName: entity?.legalName ?? 'Child company',
    };
  }

  return { childCompanyDesk: false };
}
