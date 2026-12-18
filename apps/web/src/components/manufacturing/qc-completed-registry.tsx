'use client';

import { useMemo, useState } from 'react';
import { Printer, QrCode, FileCheck, Pencil } from 'lucide-react';
import {
  MfgActionChip,
  MfgExpandableCard,
  MfgStatTile,
} from '@/components/manufacturing/mfg-mobile';
import { MfgCard, MfgSectionHeader, MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import {
  HoneyQcCertificate,
  QC_CERTIFICATE_PRINT_STYLE,
  type QcCertificateData,
} from '@/components/manufacturing/honey-qc-certificate';
import { HoneyCanSticker } from '@/components/manufacturing/honey-can-sticker';

export type QcCompletedCan = {
  id: string;
  canNo: string;
  barcode: string;
  honeyTypeName: string | null;
  netWeightKg: number;
  moisturePct: number | null;
  sugarBrickValue: number | null;
  roomTempC: number | null;
  status: string;
  qcAt: string | null;
  grnId?: string | null;
};

export function QcCompletedRegistry({
  cans,
  poLabel,
  onEdit,
}: {
  cans: QcCompletedCan[];
  poLabel?: (grnId: string | null | undefined) => string | undefined;
  onEdit?: (canId: string) => void;
}) {
  const [sheet, setSheet] = useState<{ mode: 'cert' | 'barcode'; can: QcCompletedCan } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const totalKg = cans.reduce((s, c) => s + c.netWeightKg, 0);
    return { count: cans.length, totalKg };
  }, [cans]);

  const toCert = (c: QcCompletedCan): QcCertificateData => ({
    canNo: c.canNo,
    barcode: c.barcode,
    honeyType: c.honeyTypeName,
    netWeightKg: c.netWeightKg,
    moisturePct: c.moisturePct ?? '—',
    sugarBrickValue: c.sugarBrickValue ?? '—',
    roomTempC: c.roomTempC ?? '—',
    qcDate: c.qcAt ?? undefined,
    status: 'QC PASSED',
  });

  if (!cans.length) {
    return (
      <MfgCard className="text-center py-10 text-stone-500 text-sm">
        No QC-completed cans yet. Pass first-time QC on quarantine cans above.
      </MfgCard>
    );
  }

  return (
    <>
      <style>{QC_CERTIFICATE_PRINT_STYLE}</style>

      {sheet ? (
        <div className="hidden print:block">
          {sheet.mode === 'cert' ? (
            <HoneyQcCertificate
              id="qc-registry-print-cert"
              data={toCert(sheet.can)}
              className="honey-qc-print-target border-none shadow-none"
            />
          ) : (
            <div id="qc-registry-print-barcode" className="honey-can-sticker-print">
              <HoneyCanSticker code={sheet.can.barcode} />
            </div>
          )}
        </div>
      ) : null}

      <MfgSheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        title={sheet?.mode === 'cert' ? 'QC certificate' : 'Can barcode'}
        description={sheet?.can.canNo}
      >
        {sheet?.mode === 'cert' ? (
          <div className="space-y-4">
            <HoneyQcCertificate id="qc-sheet-cert" data={toCert(sheet.can)} />
            <button
              type="button"
              className="w-full min-h-11 rounded-xl bg-emerald-800 text-white font-semibold text-sm"
              onClick={() => {
                setSheet(null);
                requestAnimationFrame(() => {
                  const el = document.getElementById('qc-registry-print-cert');
                  if (el) {
                    el.classList.add('honey-qc-print-target');
                    window.print();
                    el.classList.remove('honey-qc-print-target');
                  }
                });
              }}
            >
              <Printer size={16} className="inline mr-2" />
              Print certificate
            </button>
          </div>
        ) : sheet ? (
          <div className="space-y-4">
            <HoneyCanSticker code={sheet.can.barcode} className="mx-auto" />
            <button
              type="button"
              className="w-full min-h-11 rounded-xl bg-emerald-800 text-white font-semibold text-sm"
              onClick={() => {
                setSheet(null);
                requestAnimationFrame(() => window.print());
              }}
            >
              <Printer size={16} className="inline mr-2" />
              Print barcode
            </button>
          </div>
        ) : null}
      </MfgSheet>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <MfgStatTile label="QC passed" value={stats.count} />
          <MfgStatTile label="Total honey" value={`${stats.totalKg.toLocaleString('en-IN')} kg`} />
        </div>

        <div className="hidden md:block">
          <MfgResponsiveTable
            rows={cans}
            rowKey={(c) => c.id}
            mobileTitle={(c) => c.canNo}
            mobileSubtitle={(c) => c.barcode}
            mobileActions={(c) => registryActions(c, setSheet, onEdit)}
            columns={[
              {
                key: 'can',
                label: 'Can #',
                mobilePrimary: true,
                render: (c) => <span className="font-mono font-bold text-emerald-900">{c.canNo}</span>,
              },
              {
                key: 'ean',
                label: 'EAN-13',
                mobileSecondary: true,
                render: (c) => <span className="font-mono text-xs tracking-wide">{c.barcode}</span>,
              },
              {
                key: 'type',
                label: 'Honey',
                render: (c) => c.honeyTypeName ?? '—',
              },
              {
                key: 'kg',
                label: 'Net kg',
                align: 'right',
                render: (c) => c.netWeightKg.toLocaleString('en-IN'),
              },
              {
                key: 'mo',
                label: 'Moisture %',
                align: 'right',
                render: (c) => (c.moisturePct != null ? c.moisturePct : '—'),
              },
              {
                key: 'brick',
                label: 'Sugar brick',
                align: 'right',
                render: (c) => (c.sugarBrickValue != null ? c.sugarBrickValue : '—'),
              },
              {
                key: 'temp',
                label: '°C',
                align: 'right',
                render: (c) => (c.roomTempC != null ? c.roomTempC : '—'),
              },
              {
                key: 'qc',
                label: 'QC date',
                render: (c) =>
                  c.qcAt
                    ? new Date(c.qcAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
                    : '—',
              },
              {
                key: 'po',
                label: 'PO',
                render: (c) => (poLabel && c.grnId ? poLabel(c.grnId) ?? '—' : '—'),
              },
              {
                key: 'status',
                label: 'Status',
                render: (c) => <MfgStatusChip status={c.status} />,
              },
              {
                key: 'actions',
                label: '',
                render: (c) => (
                  <div className="flex flex-wrap gap-1 justify-end">
                    {registryActions(c, setSheet, onEdit, true)}
                  </div>
                ),
              },
            ]}
          />
        </div>

        <div className="md:hidden space-y-2">
          <MfgSectionHeader title="QC complete cans" hint="Tap to expand · reprint anytime" />
          {cans.map((c) => {
            const expanded = expandedId === c.id;
            return (
              <MfgExpandableCard
                key={c.id}
                title={c.canNo}
                subtitle={`${c.barcode} · ${c.netWeightKg} kg`}
                status={<MfgStatusChip status="AVAILABLE" />}
                expanded={expanded}
                onToggle={() => setExpandedId(expanded ? null : c.id)}
                meta={
                  <>
                    <MfgStatTile label="Moisture" value={c.moisturePct != null ? `${c.moisturePct}%` : '—'} />
                    <MfgStatTile label="Brick" value={c.sugarBrickValue ?? '—'} />
                  </>
                }
                actions={registryActions(c, setSheet, onEdit)}
              >
                <HoneyQcCertificate data={toCert(c)} className="max-w-full text-xs" />
              </MfgExpandableCard>
            );
          })}
        </div>
      </div>
    </>
  );
}

function registryActions(
  c: QcCompletedCan,
  setSheet: (v: { mode: 'cert' | 'barcode'; can: QcCompletedCan }) => void,
  onEdit?: (id: string) => void,
  compact?: boolean,
) {
  return (
    <>
      <MfgActionChip variant="primary" onClick={() => setSheet({ mode: 'cert', can: c })}>
        <FileCheck size={compact ? 12 : 14} /> Cert
      </MfgActionChip>
      <MfgActionChip onClick={() => setSheet({ mode: 'barcode', can: c })}>
        <QrCode size={compact ? 12 : 14} /> Barcode
      </MfgActionChip>
      {onEdit ? (
        <MfgActionChip onClick={() => onEdit(c.id)}>
          <Pencil size={compact ? 12 : 14} /> Edit
        </MfgActionChip>
      ) : null}
    </>
  );
}
