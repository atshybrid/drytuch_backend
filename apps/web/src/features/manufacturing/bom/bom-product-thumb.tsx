'use client';

import { Package } from 'lucide-react';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';

export type BomProductRef = {
  id?: string;
  code?: string;
  name?: string;
  imageUrl?: string | null;
};

export function resolveBomProductImage(product?: BomProductRef | null) {
  if (!product?.imageUrl) return null;
  return resolveUploadMediaUrl(product.imageUrl);
}

export function BomProductThumb({
  product,
  label,
  size = 'md',
  className,
}: {
  product?: BomProductRef | null;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const src = resolveBomProductImage(product);
  const dim =
    size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-9 w-9' : 'h-11 w-11';
  const alt = label ?? product?.name ?? product?.code ?? 'Product';

  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={cn(
          dim,
          'shrink-0 rounded-lg border border-stone-200 object-cover bg-white shadow-sm',
          className,
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        dim,
        'shrink-0 rounded-lg border border-stone-200 bg-stone-100 flex items-center justify-center text-stone-400',
        className,
      )}
      aria-hidden
    >
      <Package size={size === 'lg' ? 22 : size === 'sm' ? 14 : 18} />
    </div>
  );
}
