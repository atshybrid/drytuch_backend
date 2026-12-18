'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';

/** Store mark — tenant logo, or brand wordmark (never platform Gumasta icon). */
export function BrandLogo({
  className,
  heightClass = 'h-11 sm:h-12 md:h-14',
  href = '/',
  light = false,
}: {
  className?: string;
  heightClass?: string;
  href?: string;
  /** On dark hero / dark footer — light wordmark or inverted logo */
  light?: boolean;
}) {
  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });

  const rawLogo = store?.logoUrl?.trim() ?? '';
  // Keep /uploads relative so SSR and client render the same src (no hydration mismatch);
  // the shop host proxies /uploads.
  const src = !rawLogo ? '' : rawLogo.startsWith('/uploads/') ? rawLogo : resolveUploadMediaUrl(rawLogo);
  const alt = store?.brandName || store?.name || 'Home';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (!src || imgFailed) {
    return (
      <Link
        href={href}
        className={cn(
          'font-display shrink-0 text-xl tracking-tight sm:text-2xl',
          light ? 'text-white' : 'text-forest',
          className,
        )}
        aria-label={alt}
      >
        {alt}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className={cn(
        'inline-flex shrink-0 items-center',
        light
          ? 'px-0 py-0'
          : 'rounded-xl bg-white/90 px-2 py-1 shadow-sm ring-1 ring-forest/10',
        className,
      )}
      aria-label={alt}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className={cn(
          heightClass,
          'w-auto max-w-[11rem] object-contain object-left sm:max-w-[13rem]',
          light && 'brightness-0 invert',
        )}
        decoding="async"
        onError={() => setImgFailed(true)}
      />
    </Link>
  );
}
