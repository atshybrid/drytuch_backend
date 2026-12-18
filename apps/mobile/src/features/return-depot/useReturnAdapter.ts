import { useCallback, useEffect, useRef, useState } from 'react';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { formatBranchProductDisplayName } from '../../lib/stock-display';
import type { BranchStockItem } from '../../screens/manufacturing/stock/stock-types';
import type { ReturnData, ReturnRecord, ReturnStatus, SubmitPayload } from './types';

export const EMPTY_RETURN_DATA: ReturnData = {
  items: [],
  returns: [],
  approverLabel: 'Manufacturing admin',
};

type ApiReturnRow = {
  id: string;
  returnNo?: string;
  status: string;
  lines?: Array<{ productName?: string; variantName?: string; quantity: number }>;
  notes?: string | null;
  rejectedReason?: string | null;
  stockTransferNo?: string | null;
  stockTransferStatus?: string | null;
  createdAt?: string;
};

function onHandQty(row: BranchStockItem) {
  return Math.max(0, Math.round(row.outletQuantity ?? row.quantity));
}

function mapStatus(raw?: string): ReturnStatus {
  const s = (raw ?? 'PENDING').toUpperCase();
  if (s === 'PENDING') return 'pending';
  if (s === 'REJECTED') return 'rejected';
  if (s === 'RECEIVED') return 'received';
  if (s === 'DISPATCHED' || s === 'APPROVED') return 'approved';
  return 'approved';
}

function whenLabel(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (sameDay) return `Today ${time}`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function skuLabel(row: BranchStockItem): string {
  const sku = row.sku?.trim();
  if (sku) return sku.toUpperCase();
  const name = row.productName.trim();
  if (/^FG-/i.test(name)) return name.split(/\s/)[0].toUpperCase();
  return row.variantId.slice(0, 8).toUpperCase();
}

function normalizeApiLines(
  lines: unknown,
): Array<{ productName?: string; variantName?: string; quantity: number }> {
  if (!Array.isArray(lines)) return [];
  return lines
    .filter((l): l is Record<string, unknown> => Boolean(l) && typeof l === 'object')
    .map((l) => ({
      productName: l.productName != null ? String(l.productName) : undefined,
      variantName: l.variantName != null ? String(l.variantName) : undefined,
      quantity: Number(l.quantity ?? 0),
    }));
}

function mapApiReturnRow(r: ApiReturnRow): ReturnRecord {
  const lineRows = normalizeApiLines(r.lines);
  const lines = lineRows.map((l) => ({
    name: formatBranchProductDisplayName(l.productName ?? 'Product', {
      variantName: l.variantName,
    }),
    qty: Number(l.quantity ?? 0),
  }));
  let by: string | undefined;
  if (r.stockTransferNo) {
    by = `Transfer ${r.stockTransferNo}${r.stockTransferStatus ? ` · ${r.stockTransferStatus}` : ''}`;
  }
  return {
    id: r.id,
    no: r.returnNo ?? r.id.slice(0, 8),
    status: mapStatus(r.status),
    when: whenLabel(r.createdAt),
    lines,
    by,
    rejectReason: r.rejectedReason?.trim() || undefined,
  };
}

function parseReturnsList(res: { data?: unknown } | null): ApiReturnRow[] {
  if (!res) return [];
  for (const payload of [res.data, res]) {
    try {
      const data = unwrapData<{ returns?: ApiReturnRow[] }>(payload);
      if (Array.isArray(data.returns)) return data.returns;
    } catch {
      // try next shape
    }
  }
  return [];
}

async function resolveApproverLabel(legalEntityId?: string | null): Promise<string> {
  try {
    const res = await manufacturingApi.listLegalEntities();
    const data = unwrapData<{ entities?: Array<{ id: string; isPrimary?: boolean }>; legalEntities?: Array<{ id: string; isPrimary?: boolean }> }>(
      res.data,
    );
    const list = data.entities ?? data.legalEntities ?? [];
    const le = legalEntityId ? list.find((e) => e.id === legalEntityId) : list.find((e) => e.isPrimary);
    if (le && le.isPrimary === false) return 'Child company admin';
  } catch {
    // default
  }
  return 'Manufacturing admin';
}

function mergeReturnLists(server: ReturnRecord[], pinned: Map<string, ReturnRecord>): ReturnRecord[] {
  const serverIds = new Set(server.map((r) => r.id));
  const ordered = [...server];
  for (const r of pinned.values()) {
    if (!serverIds.has(r.id)) ordered.unshift(r);
  }
  return ordered;
}

export function useReturnAdapter(branchId: string | undefined, legalEntityId?: string | null) {
  const [data, setData] = useState<ReturnData>(EMPTY_RETURN_DATA);
  const [loading, setLoading] = useState(true);
  const loadGenRef = useRef(0);
  /** Returns confirmed by create or prior successful list — kept until server list includes them. */
  const pinnedReturnsRef = useRef<Map<string, ReturnRecord>>(new Map());

  const load = useCallback(
    async (mergeReturn?: ReturnRecord | null) => {
      if (!branchId) {
        pinnedReturnsRef.current.clear();
        setData(EMPTY_RETURN_DATA);
        setLoading(false);
        return;
      }
      const gen = ++loadGenRef.current;
      setLoading(true);
      try {
        const [stockRes, returnsRes, approverLabel] = await Promise.all([
          manufacturingApi.branchStock(branchId),
          manufacturingApi.listBranchStockReturns(branchId).catch(() => null),
          resolveApproverLabel(legalEntityId),
        ]);
        if (gen !== loadGenRef.current) return;

        const stock = unwrapData<{ items?: BranchStockItem[] }>(stockRes.data);
        const items = (stock.items ?? [])
          .map((row) => {
            const onHand = onHandQty(row);
            const name = formatBranchProductDisplayName(row.productName, {
              brandName: row.brandName,
              variantName: row.variantName,
            });
            return {
              id: row.variantId,
              sku: skuLabel(row),
              name,
              onHand,
            };
          })
          .filter((i) => i.onHand > 0)
          .sort((a, b) => a.name.localeCompare(b.name));

        if (mergeReturn) {
          pinnedReturnsRef.current.set(mergeReturn.id, mergeReturn);
        }

        let serverReturns = returnsRes ? parseReturnsList(returnsRes).map(mapApiReturnRow) : null;
        if (serverReturns) {
          for (const r of serverReturns) {
            pinnedReturnsRef.current.set(r.id, r);
          }
        }

        setData((prev) => {
          const baseServer = serverReturns ?? (returnsRes === null ? prev.returns : []);
          const returns = mergeReturnLists(baseServer, pinnedReturnsRef.current);
          return { items, returns, approverLabel };
        });
      } catch {
        if (gen !== loadGenRef.current) return;
        setData((prev) => ({
          ...prev,
          approverLabel: prev.approverLabel || 'Manufacturing admin',
        }));
      } finally {
        if (gen === loadGenRef.current) setLoading(false);
      }
    },
    [branchId, legalEntityId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const submit = useCallback(
    async (p: SubmitPayload) => {
      if (!branchId) throw new Error('No branch');
      const noteParts = [p.reason, p.notes?.trim()].filter(Boolean);
      const lines = p.lines.map((l) => {
        const item = data?.items.find((i) => i.id === l.itemId);
        return {
          variantId: l.itemId,
          productName: item?.name ?? 'Product',
          quantity: l.qty,
        };
      });
      const createRes = await manufacturingApi.createBranchStockReturn(branchId, {
        lines,
        notes: noteParts.join(': ') || 'Branch stock return to company depot',
      });
      let created: ReturnRecord | null = null;
      try {
        const payload = unwrapData<{ return?: ApiReturnRow }>(createRes.data);
        if (payload.return?.id) created = mapApiReturnRow(payload.return);
      } catch {
        // list refresh still runs below
      }
      await load(created);
    },
    [branchId, data?.items, load],
  );

  const reload = useCallback(() => load(), [load]);

  return { data, loading, reload, submit };
}
