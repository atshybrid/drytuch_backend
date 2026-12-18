'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, MessageCircle, PackagePlus, Send, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { getMfgPermissions } from '@/lib/mfg-permissions';
import { mfgCanBranchHq, mfgCanBranchOps } from '@/features/manufacturing/branches/branch-permissions';
import { BranchStockMobile } from '@/features/manufacturing/branches/branch-stock-mobile';
import { BranchStockInboundSection } from '@/features/manufacturing/branches/branch-stock-inbound-section';
import { useMobileViewport } from '@/lib/use-mobile-viewport';

type StockItem = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string | null;
  quantity: number;
  outletQuantity?: number;
  factoryQuantity?: number;
  unitCost: number;
  lowStock: boolean;
  imageUrl?: string | null;
};

export default function BranchStockPage() {
  const { id } = useParams<{ id: string }>();
  const perms = getMfgPermissions();
  const isHq = mfgCanBranchHq(perms);
  const canRequest = mfgCanBranchOps(perms);
  const mobileLayout = useMobileViewport();

  const q = useQuery({
    queryKey: ['mfg-branch-stock', id],
    queryFn: () => manufacturingApi.branchStock(id),
  });

  const draftM = useMutation({
    mutationFn: () => manufacturingApi.createReorderTransferDrafts({ branchId: id }),
    onSuccess: (data) => {
      const t = data.transfers?.[0];
      if (t) {
        toast.success(`Draft ${t.transferNo} created — ${t.lineCount} line(s)`);
        window.location.href = `/manufacturing/stock-transfers/${t.transferId}`;
      } else {
        toast.message(data.message ?? 'No draft created');
      }
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Draft failed'),
  });

  const notifyM = useMutation({
    mutationFn: () => manufacturingApi.notifyBranchReorder({ branchId: id }),
    onSuccess: (data) => {
      const payload = data as { sent?: boolean; whatsappUrl?: string; hint?: string };
      if (payload.sent) toast.success('Reorder alert sent via WhatsApp');
      else if (payload.whatsappUrl) {
        window.open(payload.whatsappUrl, '_blank');
        toast.message('Opened WhatsApp — send the pre-filled message');
      } else toast.message(payload.hint ?? 'No low-stock SKUs');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Notify failed'),
  });

  const data = q.data;
  const branch = data?.branch as { name?: string; code?: string; warehouseId?: string } | undefined;
  const summary = data?.summary as Record<string, number> | undefined;
  const items = (data?.items ?? []) as StockItem[];
  const threshold = Number(data?.lowStockThreshold ?? 10);
  const lowItems = items.filter((i) => i.lowStock);

  if (mobileLayout && !isHq) {
    return <BranchStockMobile branchId={id} />;
  }

  if (q.isLoading) return <MfgLoadingPanel label="Loading stock…" />;

  return (
    <div className="space-y-6">
      <BranchStockInboundSection branchId={id} warehouseId={branch?.warehouseId} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        {canRequest ? (
          <Link href={`/manufacturing/branches/${id}/stock-request`}>
            <MfgBtn><Send size={14} className="mr-1" /> Request stock from HQ</MfgBtn>
          </Link>
        ) : (
          <span />
        )}
        {isHq && (
          <Link href={`/manufacturing/stock-transfers/new?toWarehouseId=${branch?.warehouseId ?? ''}`}>
            <MfgBtn size="sm" variant="secondary"><Truck size={14} className="mr-1" />HQ transfer in</MfgBtn>
          </Link>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">SKUs on hand</p>
          <p className="text-2xl font-bold">{summary?.skuCount ?? items.length}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Counter units</p>
          <p className="text-2xl font-bold tabular-nums">{summary?.outletTotalQuantity ?? summary?.totalQuantity ?? 0}</p>
          {(summary?.factoryTotalQuantity ?? 0) > 0 ? (
            <p className="text-2xs text-stone-500 mt-1">
              Factory (all plants): {summary?.factoryTotalQuantity}
            </p>
          ) : null}
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Stock value</p>
          <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.totalValue ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm" className={lowItems.length ? 'border-rose-200 bg-rose-50/50' : ''}>
          <p className="text-2xs uppercase text-rose-700">Low stock SKUs</p>
          <p className="text-2xl font-bold">{summary?.lowSkuCount ?? lowItems.length}</p>
          <p className="text-2xs text-stone-500">Alert below {threshold} units</p>
        </MfgCard>
      </div>

      {lowItems.length > 0 && (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/80 space-y-3">
          <p className="text-sm font-medium text-amber-900 flex items-center gap-2">
            <AlertTriangle size={16} />
            {String(data?.transferHint ?? `${lowItems.length} SKU(s) need replenishment from factory`)}
          </p>
          <div className="flex flex-wrap gap-2">
            {canRequest && (
              <Link href={`/manufacturing/branches/${id}/stock-request`}>
                <MfgBtn size="sm"><Send size={14} className="mr-1" /> Request from HQ</MfgBtn>
              </Link>
            )}
            {isHq && (
              <>
                <MfgBtn size="sm" disabled={draftM.isPending} onClick={() => draftM.mutate()}>
                  <PackagePlus size={14} className="mr-1" /> Draft factory transfer
                </MfgBtn>
                <MfgBtn size="sm" variant="secondary" disabled={notifyM.isPending} onClick={() => notifyM.mutate()}>
                  <MessageCircle size={14} className="mr-1" /> WhatsApp alert
                </MfgBtn>
              </>
            )}
          </div>
        </MfgCard>
      )}

      <MfgCard className="overflow-hidden p-0">
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3 text-right">Counter</th>
                <th className="px-4 py-3 text-right">Factory</th>
                <th className="px-4 py-3 text-right">Value</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {!items.length ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center">
                    <p className="text-stone-500 mb-3">No finished goods in this branch warehouse</p>
                    {canRequest ? (
                      <Link href={`/manufacturing/branches/${id}/stock-request`}>
                        <MfgBtn size="sm"><Send size={14} className="mr-1" /> Request stock from HQ</MfgBtn>
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.variantId} className={`border-b border-stone-100 ${item.lowStock ? 'bg-rose-50/30' : ''}`}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{item.productName}</p>
                      {item.variantName ? <p className="text-2xs text-stone-500">{item.variantName}</p> : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{item.sku ?? '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">
                      {item.outletQuantity ?? item.quantity}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-stone-600">
                      {item.factoryQuantity ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatInr((item.outletQuantity ?? item.quantity) * item.unitCost)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.lowStock ? (
                        <span className="text-rose-700 font-medium">Low</span>
                      ) : (
                        <span className="text-emerald-700">OK</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>
    </div>
  );
}
