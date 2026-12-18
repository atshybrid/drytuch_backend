'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ClipboardCheck,
  FileText,
  Printer,
  QrCode,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  MfgActionChip,
  MfgDataTable,
  MfgExpandableCard,
  MfgStatTile,
} from '@/components/manufacturing/mfg-mobile';
import { MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { HoneyCanSticker } from '@/components/manufacturing/honey-can-sticker';

export type GrnHoneyCan = {
  id: string;
  canNo: string;
  barcode: string;
  honeyTypeName: string | null;
  netWeightKg: number;
  lineAmount: number;
  ratePerKg: number | null;
  status: string;
  qcAt: string | null;
  grossWeightKg: number | null;
  tareWeightKg: number | null;
};

export type GrnLine = {
  id: string;
  productName: string;
  netWeight: number;
  acceptedQty: number;
  rate: number;
};

export type GrnRecord = {
  id: string;
  grnNo: string;
  status: string;
  purchaseOrderId?: string | null;
  supplierName?: string | null;
  receivedDate?: string;
  isHoneyReceive?: boolean;
  totalAmount?: number;
  totalKg?: number;
  canCount?: number;
  lineCount?: number;
  poNo?: string | null;
  poCategory?: string | null;
  honeyCans?: GrnHoneyCan[];
  lines?: GrnLine[];
};

function formatMoney(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function ReceivingGrnHistory({
  grns,
  onPostGrn,
  postingId,
}: {
  grns: GrnRecord[];
  onPostGrn?: (id: string) => void;
  postingId?: string | null;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [printCan, setPrintCan] = useState<GrnHoneyCan | null>(null);

  if (!grns.length) return null;

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #grn-reprint-sticker, #grn-reprint-sticker * { visibility: visible !important; }
          #grn-reprint-sticker {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            padding: 12mm !important;
          }
        }
      `}</style>

      {printCan ? (
        <div id="grn-reprint-sticker" className="hidden print:block">
          <HoneyCanSticker code={printCan.barcode} />
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-stone-900">Recent GRNs</h2>
          <span className="text-xs text-stone-500">{grns.length} records</span>
        </div>

        {grns.map((g) => {
          const isHoney = g.isHoneyReceive || (g.canCount ?? 0) > 0;
          const expanded = expandedId === g.id;
          const cans = g.honeyCans ?? [];
          const qcDone = cans.filter((c) => c.qcAt).length;

          return (
            <MfgExpandableCard
              key={g.id}
              title={g.grnNo}
              subtitle={[g.supplierName, g.poNo ? `PO ${g.poNo}` : null].filter(Boolean).join(' · ')}
              status={<MfgStatusChip status={g.status} />}
              expanded={expanded}
              onToggle={() => setExpandedId(expanded ? null : g.id)}
              meta={
                <>
                  <MfgStatTile
                    label={isHoney ? 'Cans' : 'Lines'}
                    value={isHoney ? g.canCount ?? cans.length : g.lineCount ?? g.lines?.length ?? 0}
                  />
                  <MfgStatTile label="Net kg" value={(g.totalKg ?? 0).toLocaleString('en-IN')} />
                  <MfgStatTile label="Amount" value={formatMoney(g.totalAmount ?? 0)} />
                  {isHoney && cans.length > 0 ? (
                    <MfgStatTile label="QC done" value={`${qcDone}/${cans.length}`} hint="cans" />
                  ) : null}
                  {g.receivedDate ? (
                    <span className="text-xs text-stone-500 self-center">{g.receivedDate}</span>
                  ) : null}
                </>
              }
              actions={
                <>
                  {g.status === 'DRAFT' && onPostGrn ? (
                    <MfgActionChip variant="primary" onClick={() => onPostGrn(g.id)}>
                      <Truck size={14} /> Post to quarantine
                    </MfgActionChip>
                  ) : null}
                  {isHoney && cans.length > 0 ? (
                    <MfgActionChip
                      onClick={() => {
                        setPrintCan(cans[0]);
                        requestAnimationFrame(() => window.print());
                      }}
                    >
                      <Printer size={14} /> Reprint all barcodes
                    </MfgActionChip>
                  ) : null}
                  <Link href={`/manufacturing/quality`}>
                    <MfgActionChip>
                      <ClipboardCheck size={14} /> QC release
                    </MfgActionChip>
                  </Link>
                  {g.supplierName ? (
                    <Link href="/manufacturing/ledger">
                      <MfgActionChip>
                        <Wallet size={14} /> Farmer ledger
                      </MfgActionChip>
                    </Link>
                  ) : null}
                  {g.purchaseOrderId ? (
                    <Link href={`/manufacturing/purchase-orders`}>
                      <MfgActionChip>
                        <FileText size={14} /> View PO
                      </MfgActionChip>
                    </Link>
                  ) : null}
                </>
              }
            >
              {isHoney && cans.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">
                    Honey cans — tap reprint per can
                  </p>
                  <MfgDataTable
                    columns={[
                      { key: 'can', label: 'Can #' },
                      { key: 'barcode', label: 'EAN-13' },
                      { key: 'net', label: 'Net kg', align: 'right' },
                      { key: 'amount', label: 'Amount', align: 'right' },
                      { key: 'status', label: 'Status' },
                      { key: 'actions', label: '' },
                    ]}
                    rows={cans.map((c) => ({
                      can: <span className="font-mono font-semibold">{c.canNo}</span>,
                      barcode: (
                        <span className="font-mono text-xs tracking-wide">{c.barcode}</span>
                      ),
                      net: c.netWeightKg.toLocaleString('en-IN'),
                      amount: formatMoney(c.lineAmount),
                      status: (
                        <span className="flex flex-col gap-0.5">
                          <MfgStatusChip status={c.status} />
                          {c.qcAt ? (
                            <span className="text-2xs text-emerald-600">QC ✓</span>
                          ) : null}
                        </span>
                      ),
                      actions: (
                        <MfgActionChip
                          onClick={() => {
                            setPrintCan(c);
                            requestAnimationFrame(() => window.print());
                          }}
                        >
                          <QrCode size={12} /> Reprint
                        </MfgActionChip>
                      ),
                    }))}
                  />
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {cans.slice(0, 6).map((c) => (
                      <div key={c.id} className="rounded-xl border border-dashed border-emerald-300 p-2 bg-white">
                        <HoneyCanSticker code={c.barcode} className="mx-auto" />
                        <p className="text-center text-2xs text-stone-500 mt-1 font-mono">{c.canNo}</p>
                      </div>
                    ))}
                  </div>
                  {cans.length > 6 ? (
                    <p className="text-xs text-stone-500 text-center">
                      +{cans.length - 6} more cans — expand table for full list
                    </p>
                  ) : null}
                </div>
              ) : g.lines && g.lines.length > 0 ? (
                <MfgDataTable
                  columns={[
                    { key: 'product', label: 'Material' },
                    { key: 'qty', label: 'Accepted', align: 'right' },
                    { key: 'rate', label: 'Rate', align: 'right' },
                    { key: 'amount', label: 'Amount', align: 'right' },
                  ]}
                  rows={g.lines.map((l) => ({
                    product: l.productName,
                    qty: l.acceptedQty.toLocaleString('en-IN'),
                    rate: formatMoney(l.rate),
                    amount: formatMoney(l.netWeight * l.rate),
                  }))}
                />
              ) : (
                <p className="text-sm text-stone-500">No line details</p>
              )}
            </MfgExpandableCard>
          );
        })}
      </div>
    </>
  );
}
