'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { shopMediaUrl } from '@/lib/video';

function isImageReady(el: HTMLImageElement | null): boolean {
  return Boolean(el && el.complete && el.naturalWidth > 0);
}

/** Native img for arbitrary storefront URLs (admin-entered / CDN) — avoids Next Image domain blocks. */
export function SafeImage({
  src,
  alt,
  className,
  fill,
  priority = false,
  zoom = false,
  fit = 'cover',
  skeletonClassName,
  fallbackSrc,
}: {
  src: string;
  alt: string;
  className?: string;
  fill?: boolean;
  /** Load eagerly (hero / active gallery image). */
  priority?: boolean;
  /** Subtle hover/focus zoom for product media. */
  zoom?: boolean;
  /** cover crops to fill the box; contain shows the full image. */
  fit?: 'cover' | 'contain';
  skeletonClassName?: string;
  /** Used when primary src 404s (e.g. banner .webp missing locally). */
  fallbackSrc?: string;
}) {
  const resolvedSrc = useMemo(() => shopMediaUrl(src), [src]);
  const resolvedFallback = useMemo(
    () => (fallbackSrc ? shopMediaUrl(fallbackSrc) : undefined),
    [fallbackSrc],
  );
  const [activeSrc, setActiveSrc] = useState(resolvedSrc);
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  const syncReadyState = useCallback(() => {
    if (isImageReady(imgRef.current)) {
      setLoaded(true);
      setError(false);
    }
  }, []);

  // Cached images fire load before React attaches handlers — check after paint.
  useLayoutEffect(() => {
    setActiveSrc(resolvedSrc);
    setLoaded(false);
    setError(false);
    syncReadyState();
  }, [resolvedSrc, syncReadyState]);

  const imgClass = cn(
    fill ? 'absolute inset-0 h-full w-full' : '',
    fit === 'contain' ? 'object-contain' : 'object-cover',
    zoom &&
      loaded &&
      'origin-center will-change-transform transition-transform duration-300 hover:scale-110 focus-visible:scale-110',
    className,
  );

  return (
    <span
      className={cn(
        'relative block overflow-hidden',
        fill && 'absolute inset-0 h-full w-full',
        zoom && 'group/img',
      )}
    >
      {!loaded && !error ? (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-0 z-1 animate-shimmer bg-linear-to-r from-meadow-deep via-sand to-meadow-deep bg-size-[200%_100%]',
            skeletonClassName,
          )}
        />
      ) : null}
      {error ? (
        <span
          aria-hidden
          className="absolute inset-0 z-1 flex items-center justify-center bg-meadow-deep text-caption text-muted"
        >
          Image unavailable
        </span>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        key={activeSrc}
        src={activeSrc}
        alt={alt}
        className={imgClass}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (resolvedFallback && activeSrc !== resolvedFallback) {
            setActiveSrc(resolvedFallback);
            setError(false);
            setLoaded(false);
            return;
          }
          setError(true);
          setLoaded(true);
        }}
      />
    </span>
  );
}
