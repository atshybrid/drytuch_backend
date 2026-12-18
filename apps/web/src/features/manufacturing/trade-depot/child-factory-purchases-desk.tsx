'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, PackageCheck, Wallet } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { setMfgFinanceEntityView } from '@/features/manufacturing/legal-entity/use-mfg-finance-legal-entity';
import { ChildIcPoReceiveDialog } from '@/features/manufacturing/trade-depot/child-ic-po-receive-dialog';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { MfgDeskKpiRow } from '@/components/manufacturing/mfg-desk-ui';
import {
  inwardFlowStep,
  inwardStatusPill,
  MfgIntercompanyFlowStrip,
} from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgChildIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';

export type ChildPurchaseRow = {
  id: string;
  poNo: string;
  status: string;
  orderDate?: string;
  plantBillNo?: string;
  plantBillDate?: string;
  plantBillTotal?: number;
  plantBillPaid?: number;
  plantBillDue?: number;
  plantBillStatus?: string;
  plantBillDaysLeft?: number | null;
  plantBillDueDate?: string | null;
  linkedTransferStatus?: string;
  linkedTransferNo?: string;
  plantGatePassNo?: string;
  plantGatePassStatus?: string;
  canConfirmInward?: boolean;
  lines?: Array<{
    productName: string;
    quantityOrdered: number;
    quantityReceived: number;
    rate: number;
  }>;
};


function paymentLabel(row: ChildPurchaseRow) {
  const due = Number(row.plantBillDue ?? 0);
  const total = Number(row.plantBillTotal ?? 0);
  if (total <= 0) return { text: '—', tone: 'muted' as const };
  if (due <= 0) return { text: 'Paid', tone: 'ok' as const };
  const days = row.plantBillDaysLeft;
  const daysText =
    days != null ? (days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`) : '';
  return { text: `${formatInr(due)} due · ${daysText}`, tone: 'warn' as const };
}

export function ChildFactoryPurchasesDesk() {
  const { desk, loading: deskLoading } = useTradeDepotDesk();
  const entityId = desk?.legalEntity?.id ?? desk?.employee.legalEntityId;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [receivePo, setReceivePo] = useState<{ id: string; poNo: string } | null>(null);

  const payablesQ = useQuery({
    queryKey: ['mfg-child-purchase-payables', entityId],
    queryFn: () => manufacturingApi.tradeDepotDeskPurchasePayables(),
    enabled: Boolean(desk),
  });

  const orders = useMemo(
    () => (payablesQ.data?.orders ?? []) as ChildPurchaseRow[],
    [payablesQ.data?.orders],
  );

  const payBillHref = (row: ChildPurchaseRow) => {
    const due = Number(row.plantBillDue ?? 0);
    const q = new URLSearchParams({ dir: 'OUT' });
    if (entityId) q.set('legalEntityId', entityId);
    if (due > 0) q.set('amount', String(Math.round(due)));
    if (row.plantBillNo) q.set('narration', `Factory invoice ${row.plantBillNo}`);
    return `/manufacturing/accounts/voucher?${q.toString()}`;
  };

  const openPayment = () => {
    if (entityId) setMfgFinanceEntityView(entityId);
  };

  if (deskLoading && !desk) return <MfgLoadingPanel label="Loading company…" />;

  const pendingInward = (row: ChildPurchaseRow) => {
    const st = row.linkedTransferStatus ?? '';
    if (st === 'RECEIVED') {
      return (row.lines ?? []).some((l) => l.quantityReceived < l.quantityOrdered);
    }
    if (['DISPATCHED', 'IN_TRANSIT'].includes(st)) return true;
    if (row.plantGatePassStatus === 'EXIT_APPROVED' && st !== 'RECEIVED') return true;
    return (row.lines ?? []).some((l) => l.quantityReceived < l.quantityOrdered);
  };

  const canConfirmNow = (row: ChildPurchaseRow) =>
    Boolean(
      row.canConfirmInward === true ||
        ['DISPATCHED', 'IN_TRANSIT'].includes(row.linkedTransferStatus ?? ''),
    );

  const flowActiveStep = (() => {
    const urgent = orders.find((o) => canConfirmNow(o) || pendingInward(o));
    return urgent ? inwardFlowStep(urgent) : orders[0] ? inwardFlowStep(orders[0]) : 1;
  })();

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Factory purchases"
        subtitle={
          desk?.legalEntity?.legalName
            ? `${desk.legalEntity.legalName} — track bills, confirm inward at depot, pay plant`
            : 'Your purchase orders & factory invoices'
        }
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing/trade/child' },
          { label: 'Purchases' },
        ]}
      />

      <MfgChildIntercompanyQuickNav />
      <MfgIntercompanyFlowStrip
        variant="child-purchase"
        activeStep={flowActiveStep}
        className="border-emerald-100 bg-emerald-50/30"
      />
      <p className="text-xs text-stone-600 -mt-2">
        Factory stock leaves their books on bill. Your depot stock increases only when you tap{' '}
        <strong>Confirm inward</strong> (step 5).
      </p>

      <MfgDeskKpiRow
        items={[
          {
            label: 'On order (not inward)',
            value: formatInr(Number(payablesQ.data?.onOrderValue ?? 0)),
            tone: Number(payablesQ.data?.onOrderValue) > 0 ? 'warn' : 'default',
          },
          {
            label: 'Payable to factory',
            value: formatInr(Number(payablesQ.data?.receivedPayable ?? 0)),
            tone: 'warn',
          },
          { label: 'Open POs', value: payablesQ.data?.openPurchaseOrders ?? 0 },
          { label: 'Invoices', value: orders.filter((o) => o.plantBillNo).length },
        ]}
      />

      <div className="flex flex-wrap gap-2">
        <Link href="/manufacturing/trade/child/stock">
          <MfgBtn variant="secondary" size="sm">View depot stock</MfgBtn>
        </Link>
        <Link
          href={
            entityId
              ? `/manufacturing/accounts/payments?legalEntityId=${encodeURIComponent(entityId)}`
              : '/manufacturing/accounts/payments'
          }
          onClick={() => openPayment()}
        >
          <MfgBtn variant="secondary" size="sm">
            <Wallet size={14} className="mr-1" /> Pay factory
          </MfgBtn>
        </Link>
        <Link href="/manufacturing/trade/child/purchases?tab=create">
          <MfgBtn variant="ghost" size="sm">Request stock (new PO)</MfgBtn>
        </Link>
      </div>

      <MfgCard className="overflow-hidden p-0">
        {payablesQ.isLoading ? (
          <p className="p-6 text-sm text-stone-600">Loading factory invoices…</p>
        ) : orders.length === 0 ? (
          <p className="p-6 text-sm text-stone-600">
            No factory purchases yet. When the plant bills your company (internal sale), they appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-emerald-50 text-left text-xs font-bold uppercase tracking-wide text-emerald-900">
                <tr>
                  <th className="px-3 py-3 w-8" />
                  <th className="px-3 py-3">Plant invoice</th>
                  <th className="px-3 py-3">Purchase PO</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((row) => {
                  const pay = paymentLabel(row);
                  const open = expanded === row.id;
                  const total = Number(row.plantBillTotal ?? 0);
                  const statusPill = inwardStatusPill(row);
                  return (
                    <Fragment key={row.id}>
                      <tr className="border-t border-stone-100 hover:bg-stone-50/80">
                        <td className="px-2 py-3">
                          <button
                            type="button"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
                            onClick={() => setExpanded(open ? null : row.id)}
                            aria-expanded={open}
                          >
                            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-mono font-semibold text-stone-900">
                            {row.plantBillNo ?? '—'}
                          </p>
                          <p className="text-xs text-stone-500">
                            {row.plantBillDate ?? row.orderDate}
                            {total > 0 ? ` · ${formatInr(total)}` : ''}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-mono text-stone-800">{row.poNo}</p>
                          <p className="text-xs text-stone-500">{row.status}</p>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusPill.className}`}
                          >
                            {statusPill.label}
                          </span>
                          {row.plantGatePassNo ? (
                            <p className="text-xs text-stone-500 mt-1">Gate {row.plantGatePassNo}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <p
                            className={
                              pay.tone === 'ok'
                                ? 'font-semibold text-emerald-800'
                                : pay.tone === 'warn'
                                  ? 'font-semibold text-amber-900'
                                  : 'text-stone-500'
                            }
                          >
                            {pay.text}
                          </p>
                          {row.plantBillDueDate ? (
                            <p className="text-xs text-stone-500">Due {row.plantBillDueDate}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1">
                            {pendingInward(row) && row.plantBillNo ? (
                              <MfgBtn
                                size="sm"
                                variant={canConfirmNow(row) ? 'primary' : 'secondary'}
                                disabled={!canConfirmNow(row)}
                                title={
                                  canConfirmNow(row)
                                    ? 'Record qty received at depot'
                                    : 'Enabled when factory delivery is in transit to your depot'
                                }
                                onClick={() => setReceivePo({ id: row.id, poNo: row.poNo })}
                              >
                                <PackageCheck size={14} className="mr-1" /> Confirm inward
                              </MfgBtn>
                            ) : null}
                            {Number(row.plantBillDue ?? 0) > 0 ? (
                              <Link href={payBillHref(row)} onClick={openPayment}>
                                <MfgBtn size="sm" variant="secondary">Pay bill</MfgBtn>
                              </Link>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {open ? (
                        <tr key={`${row.id}-detail`} className="border-t border-stone-100 bg-stone-50/50">
                          <td colSpan={6} className="px-4 py-3">
                            <p className="text-xs font-bold uppercase text-stone-500 mb-2">Line items</p>
                            <ul className="space-y-1 text-sm">
                              {(row.lines ?? []).map((l, i) => (
                                <li key={i} className="flex flex-wrap justify-between gap-2">
                                  <span>{l.productName}</span>
                                  <span className="tabular-nums text-stone-700">
                                    Inward {l.quantityReceived} / {l.quantityOrdered} · {formatInr(l.rate)}/unit
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </MfgCard>

      <ChildIcPoReceiveDialog
        poId={receivePo?.id ?? null}
        poNo={receivePo?.poNo}
        open={Boolean(receivePo)}
        onClose={() => setReceivePo(null)}
      />
    </div>
  );
}
