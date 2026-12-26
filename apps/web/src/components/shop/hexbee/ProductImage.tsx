'use client';

import { useEffect, useState } from 'react';
import { isPackArt, packFallback, packImage, type HexBeeKind } from './pack-image';

type Props = {
  src?: string | null;
  slug?: string;
  kind?: HexBeeKind;
  alt: string;
  className?: string;
  eager?: boolean;
};

/** Product picture. Falls back to the pack picture when a photo is missing or broken. */
export function ProductImage({ src, slug, kind = 'honey', alt, className = '', eager = false }: Props) {
  const wanted = packImage(src, slug, kind);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [wanted]);
  const url = broken ? packFallback(slug, kind) : wanted;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      width={560}
      height={560}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setBroken(true)}
      className={`hb-pic ${isPackArt(url) ? 'is-pack' : 'is-photo'} ${className}`}
    />
  );
}
