'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCanFinance } from '@/lib/mfg-permissions';
import { MfgLegalEntityScopeBar, useMfgFinanceLegalEntity } from '@/components/manufacturing/mfg-legal-entity-scope-bar';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import {
  MfgBtn,
  MfgCard,
  MfgInlineError,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

type Transfer = {
  id: string;
  transferNo: string;
  transferDate: string;
  amount: number;
  approvalStatus: string;
  branch?: { code?: string; name?: string } | null;
  bankAccount?: { label?: string; bankName?: string } | null;
  depositSlipUrl?: string | null;
  utrNumber?: string | null;
  notesDisplay?: string | null;
};

export default function MfgCashTransfersPage() {
  const perms = getMfgPermissions();
  const canAccess = mfgCanFinance(perms);
  const { effectiveEntityId, entityName } = useMfgFinanceLegalEntity();
  const qc = useQueryClient();

  const listQ = useQuery({
    queryKey: ['mfg-cash-transfers', 'pending', effectiveEntityId],
    queryFn: async () => {
      const res = await manufacturingApi.listCashTransfers({
        status: 'PENDING_APPROVAL',
        legalEntityId: effectiveEntityId,
      });
      return (res.transfers ?? []) as Transfer[];
    },
    enabled: canAccess,
  });

  const approveM = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveCashTransfer(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-cash-transfers'] }),
  });

  const rejectM = useMutation({
    mutationFn: (id: string) => manufacturingApi.rejectCashTransfer(id, 'Rejected from admin'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-cash-transfers'] }),
  });

  const transfers = listQ.data ?? [];

  return (
    <MfgRoleGate allowed={canAccess}>
      <div className="space-y-6">
        <MfgLegalEntityScopeBar hint="Only deposits from retail branches under this GST company." />

        <MfgPageHeader
          eyebrow="Accounts"
          title="Branch cash deposits"
          subtitle={
            entityName
              ? `Approve branch → bank deposits for ${entityName}`
              : 'Approve cash moved from branch drawer to company bank'
          }
          breadcrumb={[
            { label: 'Dashboard', href: '/manufacturing' },
            { label: 'Accounts', href: '/manufacturing/accounts' },
            { label: 'Cash deposits' },
          ]}
        />

        <MfgCard>
          <p className="text-sm text-stone-600 mb-4">
            Branch managers submit deposits from the mobile cash ledger (max = manager safe minus pending requests).
            Approval posts <strong>cash OUT</strong> on the branch ledger and <strong>bank IN</strong> on the linked
            account. Approved branch expenses also post cash OUT first — they reduce how much can be deposited.
          </p>
          {listQ.isError ? <MfgInlineError message="Failed to load transfers" /> : null}
          <MfgResponsiveTable className="border-0 shadow-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                  <th className="py-2 pr-3">Transfer</th>
                  <th className="py-2 pr-3">Branch</th>
                  <th className="py-2 pr-3">To bank</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 pr-3">Ref / slip</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {listQ.isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-stone-500">Loading…</td>
                  </tr>
                ) : transfers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-stone-500">No pending cash deposits</td>
                  </tr>
                ) : (
                  transfers.map((t) => (
                    <tr key={t.id} className="border-b border-stone-100">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{t.transferNo}</div>
                        <div className="text-xs text-stone-500">{t.transferDate}</div>
                      </td>
                      <td className="py-2.5 pr-3">{t.branch?.name ?? t.branch?.code ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {t.bankAccount?.label ?? t.bankAccount?.bankName ?? 'Bank ledger'}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{formatInr(t.amount)}</td>
                      <td className="py-2.5 pr-3 text-xs max-w-[200px]">
                        {t.depositSlipUrl ? (
                          <a
                            href={t.depositSlipUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block"
                          >
                            <img
                              src={t.depositSlipUrl}
                              alt="Deposit slip"
                              className="w-14 h-14 object-cover rounded border border-stone-200"
                            />
                            <span className="text-emerald-800 underline mt-1 inline-block">Open slip</span>
                          </a>
                        ) : (
                          <span className="text-stone-400">No photo</span>
                        )}
                        {t.utrNumber ? (
                          <div className="text-stone-600 mt-1">UTR {t.utrNumber}</div>
                        ) : null}
                        {t.notesDisplay ? (
                          <div className="text-stone-500 mt-0.5 truncate" title={t.notesDisplay}>
                            {t.notesDisplay}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex gap-2 justify-end flex-wrap">
                          <MfgBtn
                            size="sm"
                            onClick={() => approveM.mutate(t.id)}
                            disabled={approveM.isPending || rejectM.isPending}
                          >
                            Approve
                          </MfgBtn>
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            onClick={() => rejectM.mutate(t.id)}
                            disabled={approveM.isPending || rejectM.isPending}
                          >
                            Reject
                          </MfgBtn>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      </div>
    </MfgRoleGate>
  );
}
