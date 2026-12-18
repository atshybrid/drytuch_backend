'use client';

import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import Link from 'next/link';
import { TreasuryMovementsPanel } from '@/components/manufacturing/treasury-movements-panel';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';

export default function AccountsPaymentsPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCan('manufacture.ledger', perms);

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Payments"
          subtitle="Money out — approved expenses, supplier payments, cash → bank transfers"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Payments' },
          ]}
        />
        <div className="flex justify-end">
          <Link href="/manufacturing/accounts/voucher?dir=OUT">
            <MfgBtn variant="secondary">Record payment</MfgBtn>
          </Link>
        </div>
        <TreasuryMovementsPanel mode="payments" />
      </div>
    </MfgRoleGate>
  );
}
