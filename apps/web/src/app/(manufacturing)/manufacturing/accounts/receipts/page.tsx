'use client';

import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import Link from 'next/link';
import { TreasuryMovementsPanel } from '@/components/manufacturing/treasury-movements-panel';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';

export default function AccountsReceiptsPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms);

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Receipts"
          subtitle="Money in — sale collections, other income, deposits posted to cash book"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Receipts' },
          ]}
        />
        <div className="flex justify-end">
          <Link href="/manufacturing/accounts/voucher?dir=IN">
            <MfgBtn variant="secondary">Record receipt</MfgBtn>
          </Link>
        </div>
        <TreasuryMovementsPanel mode="receipts" />
      </div>
    </MfgRoleGate>
  );
}
