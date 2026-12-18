import { ManufactureLedgerEntryType } from '@prisma/client';

export interface LedgerClearSource {
  title: string;
  detail?: string;
  billId?: string;
  billNo?: string;
  creditNoteId?: string;
  creditNoteNo?: string;
  receiptNo?: string;
  schemeName?: string;
}

export type LedgerBillRef = {
  id: string;
  billNo: string;
  billDate?: Date | null;
};

export type LedgerCreditNoteRef = {
  id: string;
  cnNo: string;
  schemeId?: string | null;
  schemeName?: string | null;
  sourceBillIds?: unknown;
};

export type LedgerRewardApplication = {
  creditNoteId: string;
  supplyBillId: string;
  amount: number;
  billNo?: string;
};

export type LedgerSourceContext = {
  bills: Map<string, LedgerBillRef>;
  billsByNo: Map<string, LedgerBillRef>;
  creditNotes: Map<string, LedgerCreditNoteRef>;
  rewardAppsByCn: Map<string, LedgerRewardApplication[]>;
};

function formatBillDate(d?: Date | null) {
  if (!d) return undefined;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function parseBillNoFromNotes(notes: string | null | undefined) {
  if (!notes) return null;
  const match =
    notes.match(/against bill\s+([A-Za-z0-9._/-]+)/i) ??
    notes.match(/applied to\s+([A-Za-z0-9._/-]+)/i);
  return match?.[1] ?? null;
}

function parseCreditNoteNoFromNotes(notes: string | null | undefined) {
  if (!notes) return null;
  const match =
    notes.match(/Scheme reward\s+([A-Za-z0-9._/-]+)/i) ??
    notes.match(/Credit note\s+([A-Za-z0-9._/-]+)/i);
  return match?.[1] ?? null;
}

function billSource(
  bill: LedgerBillRef | undefined,
  refNo: string | null | undefined,
  refId: string | null | undefined,
  prefix = 'Invoice',
): LedgerClearSource {
  const billNo = bill?.billNo ?? refNo ?? undefined;
  const dateLabel = formatBillDate(bill?.billDate);
  return {
    title: billNo ? `${prefix} ${billNo}` : prefix,
    detail: dateLabel ? `Bill date ${dateLabel}` : undefined,
    billId: bill?.id ?? refId ?? undefined,
    billNo,
  };
}

function resolveRewardTargetBill(
  entry: { refType: string | null; refId: string | null; notes: string | null; credit: number },
  cn: LedgerCreditNoteRef | undefined,
  ctx: LedgerSourceContext,
): LedgerBillRef | undefined {
  if (entry.refType === 'SUPPLY_BILL' && entry.refId) {
    return ctx.bills.get(entry.refId);
  }

  const parsedBillNo = parseBillNoFromNotes(entry.notes);
  if (parsedBillNo) {
    const byNo = ctx.billsByNo.get(parsedBillNo);
    if (byNo) return byNo;
  }

  const creditNoteId = entry.refType === 'SCHEME_REWARD' ? entry.refId : cn?.id;
  if (!creditNoteId) return undefined;

  const apps = ctx.rewardAppsByCn.get(creditNoteId) ?? [];
  const matched =
    apps.find((a) => Math.abs(a.amount - entry.credit) < 0.01) ??
    apps[0];
  if (!matched) return undefined;

  return ctx.bills.get(matched.supplyBillId) ?? (matched.billNo ? ctx.billsByNo.get(matched.billNo) : undefined);
}

function sourceBillNosFromCreditNote(
  cn: LedgerCreditNoteRef | undefined,
  ctx: LedgerSourceContext,
): string | undefined {
  if (!cn?.sourceBillIds || !Array.isArray(cn.sourceBillIds) || !cn.sourceBillIds.length) {
    return undefined;
  }
  const nos = (cn.sourceBillIds as string[])
    .map((id) => ctx.bills.get(id)?.billNo)
    .filter(Boolean) as string[];
  if (!nos.length) return undefined;
  if (nos.length === 1) return nos[0];
  if (nos.length <= 3) return nos.join(', ');
  return `${nos.slice(0, 3).join(', ')} +${nos.length - 3} more`;
}

export async function buildLedgerSourceContext(
  _tenantId: string,
  entries: Array<{
    entryType: ManufactureLedgerEntryType;
    refType: string | null;
    refId: string | null;
    refNo: string | null;
    notes: string | null;
    credit: number;
  }>,
  loaders: {
    loadBills: (ids: string[]) => Promise<LedgerBillRef[]>;
    loadBillsByNo: (nos: string[]) => Promise<LedgerBillRef[]>;
    loadCreditNotes: (ids: string[]) => Promise<LedgerCreditNoteRef[]>;
    loadRewardApplications: (creditNoteIds: string[]) => Promise<LedgerRewardApplication[]>;
  },
): Promise<LedgerSourceContext> {
  const billIds = new Set<string>();
  const billNos = new Set<string>();
  const creditNoteIds = new Set<string>();
  const rewardCnIds = new Set<string>();

  for (const e of entries) {
    if (e.refId && (e.refType === 'SUPPLY_BILL' || e.refType === 'SUPPLY_BILL_PAYMENT')) {
      billIds.add(e.refId);
    }
    if (e.refId && (e.refType === 'SCHEME_REWARD' || e.refType === 'CREDIT_NOTE')) {
      creditNoteIds.add(e.refId);
    }
    if (
      e.entryType === ManufactureLedgerEntryType.SCHEME_REWARD_USED &&
      e.refType === 'SCHEME_REWARD' &&
      e.refId
    ) {
      rewardCnIds.add(e.refId);
      creditNoteIds.add(e.refId);
    }
    if (
      e.entryType === ManufactureLedgerEntryType.CREDIT_NOTE_APPLIED &&
      e.refType === 'SUPPLY_BILL' &&
      e.refId
    ) {
      billIds.add(e.refId);
    }
    const parsedBillNo = parseBillNoFromNotes(e.notes);
    if (parsedBillNo) billNos.add(parsedBillNo);
  }

  const [bills, billsByNoRows, creditNotes, rewardApps] = await Promise.all([
    loaders.loadBills([...billIds]),
    loaders.loadBillsByNo([...billNos]),
    loaders.loadCreditNotes([...creditNoteIds]),
    loaders.loadRewardApplications([...rewardCnIds]),
  ]);

  const billsMap = new Map<string, LedgerBillRef>();
  for (const b of [...bills, ...billsByNoRows]) {
    billsMap.set(b.id, b);
  }

  const billsByNo = new Map<string, LedgerBillRef>();
  for (const b of billsMap.values()) {
    billsByNo.set(b.billNo, b);
  }

  const creditNotesMap = new Map(creditNotes.map((cn) => [cn.id, cn]));

  for (const cn of creditNotes) {
    if (!Array.isArray(cn.sourceBillIds)) continue;
    for (const billId of cn.sourceBillIds as string[]) {
      if (!billsMap.has(billId)) billIds.add(billId);
    }
  }

  if (billIds.size > billsMap.size) {
    const extraBills = await loaders.loadBills(
      [...billIds].filter((id) => !billsMap.has(id)),
    );
    for (const b of extraBills) {
      billsMap.set(b.id, b);
      billsByNo.set(b.billNo, b);
    }
  }

  const rewardAppsByCn = new Map<string, LedgerRewardApplication[]>();
  for (const app of rewardApps) {
    const list = rewardAppsByCn.get(app.creditNoteId) ?? [];
    list.push({
      ...app,
      billNo: billsMap.get(app.supplyBillId)?.billNo,
    });
    rewardAppsByCn.set(app.creditNoteId, list);
  }

  return {
    bills: billsMap,
    billsByNo,
    creditNotes: creditNotesMap,
    rewardAppsByCn,
  };
}

export function buildLedgerClearSource(
  entry: {
    entryType: ManufactureLedgerEntryType;
    refType: string | null;
    refId: string | null;
    refNo: string | null;
    notes: string | null;
    credit: number;
    debit: number;
  },
  ctx: LedgerSourceContext,
): LedgerClearSource {
  const bill =
    entry.refId && (entry.refType === 'SUPPLY_BILL' || entry.refType === 'SUPPLY_BILL_PAYMENT')
      ? ctx.bills.get(entry.refId)
      : undefined;
  const creditNote =
    entry.refId && (entry.refType === 'SCHEME_REWARD' || entry.refType === 'CREDIT_NOTE')
      ? ctx.creditNotes.get(entry.refId)
      : undefined;

  switch (entry.entryType) {
    case ManufactureLedgerEntryType.SALE_RECEIVABLE:
      return {
        ...billSource(bill, entry.refNo, entry.refId),
        detail: entry.notes?.trim() || billSource(bill, entry.refNo, entry.refId).detail,
      };

    case ManufactureLedgerEntryType.RECEIPT: {
      if (entry.refType === 'SUPPLY_BILL_PAYMENT' || bill) {
        const src = billSource(bill, entry.refNo, entry.refId);
        return {
          ...src,
          title: src.billNo ? `Receipt · ${src.billNo}` : 'Receipt',
          detail: entry.notes?.trim() || 'Payment against supply bill',
          receiptNo: entry.refType === 'RECEIPT' ? entry.refNo ?? undefined : undefined,
        };
      }
      return {
        title: entry.refNo ? `Receipt ${entry.refNo}` : 'Receipt',
        detail: entry.notes?.trim() || 'On-account collection',
        receiptNo: entry.refNo ?? undefined,
      };
    }

    case ManufactureLedgerEntryType.CASH_DISCOUNT: {
      const src = billSource(bill, entry.refNo, entry.refId);
      return {
        ...src,
        title: src.billNo ? `Cash discount · ${src.billNo}` : 'Cash discount',
        detail: entry.notes?.trim() || 'Early payment discount',
      };
    }

    case ManufactureLedgerEntryType.SCHEME_REWARD_EARNED: {
      const cnNo = creditNote?.cnNo ?? entry.refNo ?? undefined;
      const fromBills = sourceBillNosFromCreditNote(creditNote, ctx);
      const scheme = creditNote?.schemeName;
      return {
        title: cnNo ? `Scheme reward ${cnNo}` : 'Scheme reward earned',
        detail: [
          scheme ? `Scheme: ${scheme}` : undefined,
          fromBills ? `From invoice(s) ${fromBills}` : undefined,
          entry.notes?.trim(),
        ]
          .filter(Boolean)
          .join(' · ') || 'Commercial benefit earned',
        creditNoteId: creditNote?.id ?? entry.refId ?? undefined,
        creditNoteNo: cnNo,
        schemeName: scheme ?? undefined,
      };
    }

    case ManufactureLedgerEntryType.SCHEME_REWARD_USED: {
      const targetBill = resolveRewardTargetBill(entry, creditNote, ctx);
      const cnNo =
        creditNote?.cnNo ??
        parseCreditNoteNoFromNotes(entry.notes) ??
        (entry.refType === 'SCHEME_REWARD' ? entry.refNo ?? undefined : undefined);
      return {
        title: targetBill?.billNo
          ? `Reward applied · ${targetBill.billNo}`
          : cnNo
            ? `Scheme reward ${cnNo}`
            : 'Scheme reward used',
        detail: cnNo
          ? `Reward ${cnNo} adjusted against invoice`
          : entry.notes?.trim() || 'Scheme reward applied to open bill',
        billId: targetBill?.id,
        billNo: targetBill?.billNo,
        creditNoteId: creditNote?.id ?? (entry.refType === 'SCHEME_REWARD' ? entry.refId ?? undefined : undefined),
        creditNoteNo: cnNo,
        schemeName: creditNote?.schemeName ?? undefined,
      };
    }

    case ManufactureLedgerEntryType.CREDIT_NOTE_APPLIED: {
      const targetBill = bill ?? resolveRewardTargetBill(entry, creditNote, ctx);
      const cnNo = parseCreditNoteNoFromNotes(entry.notes) ?? creditNote?.cnNo;
      return {
        title: targetBill?.billNo
          ? `Credit note · ${targetBill.billNo}`
          : cnNo
            ? `Credit note ${cnNo}`
            : 'Credit note applied',
        detail: cnNo
          ? `${cnNo} applied to invoice`
          : entry.notes?.trim() || 'Credit note adjustment',
        billId: targetBill?.id,
        billNo: targetBill?.billNo,
        creditNoteNo: cnNo ?? undefined,
      };
    }

    case ManufactureLedgerEntryType.CREDIT_NOTE_ISSUED:
      return {
        title: creditNote?.cnNo ?? entry.refNo ?? 'Credit note issued',
        detail: entry.notes?.trim() || 'Credit note opened',
        creditNoteId: creditNote?.id ?? entry.refId ?? undefined,
        creditNoteNo: creditNote?.cnNo ?? entry.refNo ?? undefined,
      };

    case ManufactureLedgerEntryType.INTEREST_CHARGE:
    case ManufactureLedgerEntryType.INTEREST_RECEIPT:
    case ManufactureLedgerEntryType.INTEREST_GST:
    case ManufactureLedgerEntryType.INTEREST_WAIVED: {
      const interestBill =
        bill ??
        (entry.refId && entry.refType === 'SUPPLY_BILL' ? ctx.bills.get(entry.refId) : undefined);
      const src = billSource(interestBill, entry.refNo, entry.refId, 'Invoice');
      const prefix =
        entry.entryType === ManufactureLedgerEntryType.INTEREST_CHARGE
          ? 'Interest'
          : entry.entryType === ManufactureLedgerEntryType.INTEREST_RECEIPT
            ? 'Interest collected'
            : entry.entryType === ManufactureLedgerEntryType.INTEREST_WAIVED
              ? 'Interest waived'
              : 'GST on interest';
      return {
        ...src,
        title: src.billNo ? `${prefix} · ${src.billNo}` : prefix,
        detail: entry.notes?.trim(),
      };
    }

    case ManufactureLedgerEntryType.GRN_PAYABLE:
      return {
        title: entry.refNo ? `Purchase ${entry.refNo}` : 'Purchase (GRN)',
        detail: entry.notes?.trim() || 'Honey / material purchase',
      };

    case ManufactureLedgerEntryType.PAYMENT:
    case ManufactureLedgerEntryType.ADVANCE_PAID:
      return {
        title: entry.refNo ? `Payment ${entry.refNo}` : 'Payment',
        detail: entry.notes?.trim() || 'Paid to supplier',
      };

    default:
      return {
        title: entry.refNo ?? entry.refType ?? entry.entryType.replace(/_/g, ' '),
        detail: entry.notes?.trim(),
        billId: bill?.id,
        billNo: bill?.billNo ?? entry.refNo ?? undefined,
      };
  }
}
