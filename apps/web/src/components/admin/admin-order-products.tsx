'use client';

import Link from 'next/link';
import { Package, StickyNote } from 'lucide-react';
import { formatInr, cn } from '@/lib/utils';
import type { StoreOrder } from '@/lib/api/types';
import { ZoomableProductThumb, type LightboxImage } from '@/components/ui/image-lightbox';

function orderItemGallery(order: StoreOrder): LightboxImage[] {
  return order.items
    .filter((i) => i.image)
    .map((i) => ({
      src: i.image!,
      alt: i.name,
      caption: `${i.quantity}× ${i.name}`,
    }));
}

export function AdminOrderProducts({ order, compact }: { order: StoreOrder; compact?: boolean }) {
  const itemCount = order.itemCount ?? order.items.reduce((s, i) => s + i.quantity, 0);
  const hasGst = Number(order.gstAmount ?? 0) > 0;
  const gallery = orderItemGallery(order);

  return (
    <div
      className={cn(
        'rounded-2xl border border-forest/10 bg-white shadow-sm',
        compact ? 'p-4' : 'p-5',
      )}
    >
      {!compact ? (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="font-display text-xl text-forest">{order.orderNumber}</p>
            <p className="text-sm text-muted">
              {itemCount} item{itemCount === 1 ? '' : 's'} · {order.items.length} product
              {order.items.length === 1 ? '' : 's'}
            </p>
          </div>
          <p className="text-lg font-bold text-forest">{formatInr(order.total)}</p>
        </div>
      ) : (
        <p className="mb-3 text-[0.95rem] font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>
          Items ({itemCount})
        </p>
      )}

      <ul className={cn('space-y-3', compact ? 'mt-0' : 'mt-4')}>
        {order.items.map((item, idx) => {
          const lineTotal = item.lineTotal ?? item.price * item.quantity;
          const galleryIndex = gallery.findIndex((g) => g.src === item.image);
          return (
            <li
              key={item.id ?? `${item.productId ?? idx}-${item.name}`}
              className="flex gap-3.5 rounded-2xl border border-forest/8 bg-linear-to-br from-white to-meadow/25 p-3.5 shadow-sm"
            >
              {item.image ? (
                <ZoomableProductThumb
                  src={item.image}
                  alt={item.name}
                  caption={`${item.quantity}× ${item.name}`}
                  size="lg"
                  gallery={gallery}
                  galleryIndex={galleryIndex >= 0 ? galleryIndex : 0}
                />
              ) : (
                <div className="flex size-24 shrink-0 items-center justify-center rounded-xl bg-meadow/60 ring-1 ring-forest/10 sm:size-28">
                  <Package size={24} className="text-forest/40" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                {item.productId ? (
                  <Link
                    href={`/admin/products?highlight=${item.productId}`}
                    className="text-sm font-semibold text-forest hover:underline"
                  >
                    {item.name}
                  </Link>
                ) : (
                  <p className="text-sm font-semibold text-forest">{item.name}</p>
                )}
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                  <span>
                    Qty <strong className="text-slate-700">{item.quantity}</strong>
                    {item.unit ? ` ${item.unit}` : ''}
                  </span>
                  <span>
                    Unit price <strong className="text-slate-700">{formatInr(item.price)}</strong>
                  </span>
                  {item.sku ? (
                    <span>
                      SKU <strong className="font-mono text-slate-700">{item.sku}</strong>
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold text-forest">{formatInr(lineTotal)}</p>
                <p className="text-[10px] text-muted">
                  {item.quantity} × {formatInr(item.price)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      {!compact && order.notes ? (
        <div className="mt-4 flex gap-2 rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2.5 text-sm">
          <StickyNote size={16} className="mt-0.5 shrink-0 text-amber-800" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-900/70">
              Customer notes
            </p>
            <p className="mt-0.5 whitespace-pre-wrap text-amber-950">{order.notes}</p>
          </div>
        </div>
      ) : null}

      {!compact && order.couponCode ? (
        <p className="mt-3 text-xs text-leaf">
          Coupon applied: <strong>{order.couponCode}</strong>
        </p>
      ) : null}

      {compact ? null : (
        <div className="mt-4 space-y-1.5 border-t border-forest/10 pt-4 text-sm">
          <div className="flex justify-between text-muted">
            <span>Subtotal</span>
            <span>{formatInr(order.subtotal)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-leaf">
              <span>Discount</span>
              <span>−{formatInr(order.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-muted">
            <span>Delivery</span>
            <span>{order.shippingFee <= 0 ? 'Free' : formatInr(order.shippingFee)}</span>
          </div>
          {hasGst && Number(order.cgstAmount ?? 0) > 0 && (
            <div className="flex justify-between text-muted">
              <span>GST (incl.)</span>
              <span>{formatInr(order.gstAmount ?? 0)}</span>
            </div>
          )}
          <p className="flex justify-between border-t border-forest/10 pt-2 text-base font-bold text-forest">
            <span>Order total</span>
            <span>{formatInr(order.total)}</span>
          </p>
        </div>
      )}
    </div>
  );
}

export function AdminOrderListPreview({ order }: { order: StoreOrder }) {
  const preview = order.items.slice(0, 4);
  const extra =
    order.lineCount != null
      ? Math.max(0, order.lineCount - preview.length)
      : Math.max(0, order.items.length - preview.length);
  const gallery = orderItemGallery(order);

  if (!preview.length) return null;

  return (
    <div className="mt-3 flex items-center gap-2.5 border-t border-forest/8 pt-3">
      <div className="flex -space-x-2.5">
        {preview.map((item, idx) =>
          item.image ? (
            <ZoomableProductThumb
              key={idx}
              src={item.image}
              alt={item.name}
              caption={`${item.quantity}× ${item.name}`}
              size="sm"
              gallery={gallery}
              galleryIndex={gallery.findIndex((g) => g.src === item.image)}
              className="ring-2 ring-white"
            />
          ) : (
            <div
              key={idx}
              className="flex size-10 items-center justify-center rounded-lg bg-meadow ring-2 ring-white"
            >
              <Package size={14} className="text-forest/40" />
            </div>
          ),
        )}
      </div>
      <p className="min-w-0 flex-1 truncate text-xs leading-snug text-muted">
        {preview.map((i) => `${i.quantity}× ${i.name}`).join(' · ')}
        {extra > 0 ? ` · +${extra} more` : ''}
      </p>
    </div>
  );
}
