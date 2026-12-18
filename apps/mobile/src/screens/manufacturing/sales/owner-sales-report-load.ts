import type { BranchSummary } from '../../../lib/branch-context';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import type { SalesReportBillRow } from '../../../components/manufacturing/branch-sales-report-ui';
import type { TreasuryPeriod } from '../../../components/manufacturing/treasury-period-picker';

type ScopeMode = 'all' | 'company' | 'branch';

export function mapSalesReportBillRow(b: Record<string, unknown>): SalesReportBillRow {
  const branch = b.branch as { name?: string; legalEntityId?: string } | null | undefined;
  return {
    id: String(b.id),
    billNo: String(b.billNo ?? '—'),
    billDate: String(b.billDate ?? ''),
    createdAt: b.createdAt != null ? String(b.createdAt) : undefined,
    customerName: b.customerName != null ? String(b.customerName) : undefined,
    soldByName: b.soldByName != null ? String(b.soldByName) : undefined,
    soldByCode: b.soldByCode != null ? String(b.soldByCode) : undefined,
    createdBy: b.createdBy != null ? String(b.createdBy) : undefined,
    retailBranchId: b.retailBranchId != null ? String(b.retailBranchId) : undefined,
    branchName: branch?.name ? String(branch.name) : undefined,
    legalEntityId: branch?.legalEntityId ? String(branch.legalEntityId) : undefined,
    paymentMode: b.paymentMode != null ? String(b.paymentMode) : undefined,
    paymentLabel: b.paymentLabel != null ? String(b.paymentLabel) : undefined,
    payments: Array.isArray(b.payments)
      ? (b.payments as Array<Record<string, unknown>>).map((p) => ({
          paymentMode: p.paymentMode != null ? String(p.paymentMode) : undefined,
          amount: p.amount != null ? Number(p.amount) : undefined,
        }))
      : undefined,
    grandTotal: Number(b.grandTotal ?? 0),
    lineCount: b.lineCount != null ? Number(b.lineCount) : undefined,
    status: b.status != null ? String(b.status) : undefined,
  };
}

function sortBillsNewestFirst(rows: SalesReportBillRow[]) {
  rows.sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });
}

async function fetchBranchSales(
  branchId: string,
  period: TreasuryPeriod,
): Promise<{ bills: SalesReportBillRow[]; taxAmount: number }> {
  const res = await manufacturingApi.retailBranchSalesReport(branchId, {
    from: period.from,
    to: period.to,
  });
  const data = unwrapData<{
    bills?: Array<Record<string, unknown>>;
    summary?: { taxAmount?: number };
  }>(res.data);
  return {
    bills: (data.bills ?? []).map(mapSalesReportBillRow),
    taxAmount: Number(data.summary?.taxAmount ?? 0),
  };
}

/** Owner desk: merge per-branch reports (same path as branch sales report — reliable for today/month/custom). */
export async function loadOwnerSalesReport(params: {
  period: TreasuryPeriod;
  scopeMode: ScopeMode;
  selectedCompanyId: string | null;
  selectedBranchId: string | null;
  branches: BranchSummary[];
}): Promise<{ bills: SalesReportBillRow[]; summary: { billCount: number; grandTotal: number; taxAmount: number } }> {
  const { period, scopeMode, selectedCompanyId, selectedBranchId, branches } = params;

  let branchIds: string[] = [];
  if (scopeMode === 'branch' && selectedBranchId) {
    branchIds = [selectedBranchId];
  } else if (scopeMode === 'company' && selectedCompanyId) {
    branchIds = branches.filter((b) => b.legalEntityId === selectedCompanyId).map((b) => b.id);
  } else {
    branchIds = branches.map((b) => b.id);
  }

  if (!branchIds.length) {
    return { bills: [], summary: { billCount: 0, grandTotal: 0, taxAmount: 0 } };
  }

  const concurrency = 4;
  const parts: Array<{ bills: SalesReportBillRow[]; taxAmount: number }> = [];
  for (let i = 0; i < branchIds.length; i += concurrency) {
    const chunk = branchIds.slice(i, i + concurrency);
    const chunkParts = await Promise.all(
      chunk.map((id) => fetchBranchSales(id, period).catch(() => ({ bills: [], taxAmount: 0 }))),
    );
    parts.push(...chunkParts);
  }

  const byId = new Map<string, SalesReportBillRow>();
  let taxAmount = 0;
  for (const part of parts) {
    taxAmount += part.taxAmount;
    for (const row of part.bills) {
      byId.set(row.id, row);
    }
  }

  const bills = [...byId.values()];
  sortBillsNewestFirst(bills);
  const grandTotal = bills.reduce((s, b) => s + b.grandTotal, 0);

  return {
    bills,
    summary: {
      billCount: bills.length,
      grandTotal,
      taxAmount: Math.round(taxAmount * 100) / 100,
    },
  };
}
