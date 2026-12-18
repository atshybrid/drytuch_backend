'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, QrCode, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import {
  MfgIntercompanyFlowStrip,
  plantDeskPipelineStep,
} from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgPlantIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';

type DeskBill = {
  id: string;
  billNo: string;
  billDate?: string;
  customerName?: string;
  grandTotal: number;
  balanceDue: number;
  status: string;
  ewayBillNo?: string | null;
  ewayBillRequired?: boolean;
  icPoNo?: string | null;
  icPoId?: string | null;
  pipelineStep?: string;
  childInwardComplete?: boolean;
  deliveryTransfer?: { id: string; transferNo: string; status: string } | null;
  gatePass?: { passNo: string; status: string } | null;
};

const PIPELINE: Array<{ id: string; label: string }> = [
  { id: 'BILLED', label: '1 · Bill + credit' },
  { id: 'GATE_PENDING', label: '2 · Gate pass' },
  { id: 'GATE_EXIT', label: '3 · Gate exit' },
  { id: 'IN_TRANSIT', label: '4 · To child depot' },
  { id: 'CHILD_RECEIVED', label: '5 · Child confirmed' },
];

function pipelineLabel(step?: string) {
  const hit = PIPELINE.find((p) => p.id === step);
  return hit?.label ?? step ?? '—';
}

function gateLabel(gp?: DeskBill['gatePass']) {
  if (!gp?.passNo) return '—';
  if (gp.status === 'EXIT_APPROVED') return `${gp.passNo} · exited`;
  if (gp.status === 'PENDING') return `${gp.passNo} · at gate`;
  return `${gp.passNo} · ${gp.status}`;
}

export function InternalChildSalesDesk() {
  const qc = useQueryClient();
  const deskQ = useQuery({
    queryKey: ['mfg-internal-child-desk'],
    queryFn: () => manufacturingApi.internalChildSalesDesk(),
    refetchInterval: 45_000,
  });
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });

  const generateEway = useMutation({
    mutationFn: (billId: string) =>
      manufacturingApi.ewayBillGenerateForSupplyBill(billId, { allowMockOnFailure: true }),
    onSuccess: () => {
      toast.success('E-way bill generated');
      qc.invalidateQueries({ queryKey: ['mfg-internal-child-desk'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'E-way failed'),
  });

  const repairDelivery = useMutation({
    mutationFn: (billId: string) => manufacturingApi.repairInternalChildDelivery(billId),
    onSuccess: () => {
      toast.success('Child depot delivery repaired');
      qc.invalidateQueries({ queryKey: ['mfg-internal-child-desk'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Repair failed'),
  });

  const bills = (deskQ.data?.bills ?? []) as DeskBill[];
  const cfg = (settingsQ.data?.settings as { invoiceConfig?: Record<string, string> } | undefined)
    ?.invoiceConfig;
  const supplyLayout = cfg?.supplyBillLayout ?? 'A5_LANDSCAPE';
  const gateLayout = cfg?.gatePassLayout ?? 'A5_PORTRAIT';

  const printSupply = async (bill: DeskBill) => {
    const win = openPrintPreviewWindow(`Bill ${bill.billNo}`);
    if (!win) return toast.error('Allow pop-ups to print');
    await fetchAndShowPrintPreview(win, () => manufacturingApi.printSupplyBill(bill.id, supplyLayout), bill.billNo);
  };

  const printGate = async (bill: DeskBill) => {
    const win = openPrintPreviewWindow(`Gate ${bill.gatePass?.passNo ?? bill.billNo}`);
    if (!win) return toast.error('Allow pop-ups to print');
    await fetchAndShowPrintPreview(win, () => manufacturingApi.printGatePassForBill(bill.id, gateLayout), bill.billNo);
  };

  return (
    <div className="space-y-6 pb-10">
      <MfgPageHeader
        eyebrow="Plant · Child company"
        title="Bill to child company"
        subtitle="Bill the child company → gate exit → they confirm inward at their depot. No stock transfer screen."
        breadcrumb={[
          { label: 'Sales', href: '/manufacturing/sales' },
          { label: 'Child company' },
        ]}
        action={
          <Link href="/manufacturing/sales/internal/new">
            <MfgBtn>+ New bill to child</MfgBtn>
          </Link>
        }
      />

      <MfgPlantIntercompanyQuickNav />
      <MfgIntercompanyFlowStrip
        variant="plant-sale"
        activeStep={
          bills.length
            ? plantDeskPipelineStep(
                bills.find((b) => b.pipelineStep && b.pipelineStep !== 'CHILD_RECEIVED')?.pipelineStep ??
                  bills[0]?.pipelineStep,
              )
            : 1
        }
        className="border-emerald-100 bg-emerald-50/40"
      />
      <p className="text-xs text-stone-600 -mt-3">
        Factory stock OUT on bill (step 2). Child depot IN only after they confirm on{' '}
        <Link href="/manufacturing/trade/child/purchases" className="font-semibold text-emerald-800 underline">
          Factory purchases
        </Link>{' '}
        (step 5).
      </p>

      <MfgCard className="overflow-hidden p-0">
        {deskQ.isLoading ? (
          <p className="p-6 text-sm text-stone-600">Loading child company bills…</p>
        ) : bills.length === 0 ? (
          <p className="p-6 text-sm text-stone-600">
            No internal bills yet. Start from child IC-PO or{' '}
            <Link href="/manufacturing/sales/internal/new" className="text-emerald-800 font-semibold underline">
              new bill to child
            </Link>
            .
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-emerald-50 text-left text-xs font-bold uppercase tracking-wide text-emerald-900">
                <tr>
                  <th className="px-3 py-3">Bill / IC-PO</th>
                  <th className="px-3 py-3">Child company</th>
                  <th className="px-3 py-3">Pipeline</th>
                  <th className="px-3 py-3">Gate pass</th>
                  <th className="px-3 py-3">Transport</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3 text-right">Print / actions</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id} className="border-t border-stone-100 hover:bg-stone-50/80">
                    <td className="px-3 py-3">
                      <p className="font-mono font-semibold">{b.billNo}</p>
                      <p className="text-xs text-stone-500">{b.billDate ?? '—'}</p>
                      {b.icPoNo ? <p className="text-xs font-mono text-stone-600">{b.icPoNo}</p> : null}
                    </td>
                    <td className="px-3 py-3">{b.customerName ?? '—'}</td>
                    <td className="px-3 py-3 text-stone-800">{pipelineLabel(b.pipelineStep)}</td>
                    <td className="px-3 py-3 text-stone-700">{gateLabel(b.gatePass)}</td>
                    <td className="px-3 py-3 text-stone-700">
                      {b.deliveryTransfer
                        ? `${b.deliveryTransfer.transferNo} · ${b.deliveryTransfer.status.replace(/_/g, ' ')}`
                        : 'Auto on bill'}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums font-semibold">
                      {formatInr(b.grandTotal)}
                      {b.balanceDue > 0 ? (
                        <p className="text-xs font-normal text-amber-900">Due {formatInr(b.balanceDue)}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <MfgBtn size="sm" variant="secondary" onClick={() => void printSupply(b)}>
                          <Printer size={14} className="mr-1" /> Bill
                        </MfgBtn>
                        <MfgBtn size="sm" variant="secondary" onClick={() => void printGate(b)}>
                          <QrCode size={14} className="mr-1" /> Gate
                        </MfgBtn>
                        {b.ewayBillRequired && !b.ewayBillNo ? (
                          <MfgBtn
                            size="sm"
                            variant="ghost"
                            disabled={generateEway.isPending}
                            onClick={() => generateEway.mutate(b.id)}
                          >
                            E-way
                          </MfgBtn>
                        ) : b.ewayBillNo ? (
                          <span className="text-xs text-stone-500 self-center">E-way {b.ewayBillNo}</span>
                        ) : null}
                        {!b.deliveryTransfer && b.icPoId && b.pipelineStep !== 'CHILD_RECEIVED' ? (
                          <MfgBtn
                            size="sm"
                            variant="ghost"
                            disabled={repairDelivery.isPending}
                            onClick={() => repairDelivery.mutate(b.id)}
                          >
                            Repair dispatch
                          </MfgBtn>
                        ) : null}
                        {b.icPoId ? (
                          <Link href={`/manufacturing/trade/internal-orders/${b.icPoId}`}>
                            <MfgBtn size="sm" variant="ghost">
                              <Truck size={14} className="mr-1" /> PO
                            </MfgBtn>
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MfgCard>
    </div>
  );
}
