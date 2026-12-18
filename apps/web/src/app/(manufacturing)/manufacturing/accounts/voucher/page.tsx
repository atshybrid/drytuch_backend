'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getMfgPermissions, mfgCan, mfgCanFinance } from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { TreasuryVoucherForm } from '@/components/manufacturing/treasury-voucher-form';

export default function TreasuryVoucherPage() {
  const sp = useSearchParams();
  const defaultDir = sp.get('dir') === 'OUT' ? 'OUT' : 'IN';
  const defaultBranch = sp.get('branch') ?? '';
  const perms = getMfgPermissions();
  const canAccess = mfgCanFinance(perms) || mfgCan('manufacture.branch.manage', perms);

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgPageHeader
          eyebrow="Accounts"
          title="Record receipt or payment"
          subtitle="Manual voucher on cash / bank / UPI — posts to day book as adjustment"
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Voucher' },
          ]}
        />
        <p className="text-sm text-stone-600">
          For sales collections use <Link href="/manufacturing/sales" className="text-emerald-800 underline">Sales</Link>.
          For B2B use <Link href="/manufacturing/ledger" className="text-emerald-800 underline">Partner ledger</Link>.
        </p>
        <TreasuryVoucherForm
          defaultDirection={defaultDir}
          defaultRetailBranchId={defaultBranch}
          lockBranch={Boolean(defaultBranch)}
        />
      </div>
    </MfgRoleGate>
  );
}
