'use client';

import {
  BadgeCheck,
  HeartHandshake,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const BADGES = [
  { icon: ShieldCheck, label: 'Secure payment' },
  { icon: Package, label: 'Handmade in India' },
  { icon: HeartHandshake, label: 'Easy returns' },
  { icon: Truck, label: 'Fast delivery' },
] as const;

export function ShopTrustBadges({
  codEnabled,
  className,
  compact,
}: {
  codEnabled?: boolean;
  className?: string;
  compact?: boolean;
}) {
  const items = codEnabled
    ? [...BADGES, { icon: BadgeCheck, label: 'COD available' }]
    : BADGES;

  return (
    <ul
      className={cn(
        'grid gap-2',
        compact ? 'grid-cols-2 sm:grid-cols-3' : 'sm:grid-cols-2',
        className,
      )}
    >
      {items.map(({ icon: Icon, label }) => (
        <li
          key={label}
          className="flex items-center gap-2 rounded-xl bg-meadow/60 px-3 py-2 text-[12px] font-medium text-forest ring-1 ring-forest/8"
        >
          <Icon size={15} className="shrink-0 text-leaf" aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}

export function ProductShippingLine({
  freeShippingMin,
  shippingFee,
  className,
}: {
  freeShippingMin?: number;
  shippingFee?: number;
  className?: string;
}) {
  if (!freeShippingMin && !shippingFee) return null;

  const freeMin = Number(freeShippingMin) || 0;
  const fee = Number(shippingFee) || 0;

  let text = '';
  if (freeMin > 0 && fee > 0) {
    text = `Orders above ₹${freeMin.toLocaleString('en-IN')} get FREE delivery · below ₹${freeMin.toLocaleString('en-IN')}: ₹${fee} flat delivery`;
  } else if (freeMin > 0) {
    text = `Free delivery on orders above ₹${freeMin.toLocaleString('en-IN')}`;
  } else if (fee > 0) {
    text = `Delivery from ₹${fee} — shown before you pay`;
  }

  if (!text) return null;

  return (
    <p
      className={cn(
        'flex items-center gap-2 rounded-xl bg-leaf/10 px-3 py-2.5 text-[13px] font-medium text-forest',
        className,
      )}
    >
      <Truck size={16} className="shrink-0 text-leaf" aria-hidden />
      {text}
    </p>
  );
}
