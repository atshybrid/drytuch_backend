'use client';

import { useState } from 'react';
import { hexbeeProductArt, type HexBeeArtKind } from './hexbee-art';

type Props = {
  src?: string | null;
  alt: string;
  category?: HexBeeArtKind;
  tint?: string;
  className?: string;
  /** Checkout line thumbnail (58×58) vs product card media */
  variant?: 'card' | 'thumb';
};

export function ProductImage({
  src,
  alt,
  category,
  tint,
  className,
  variant = 'card',
}: Props) {
  const [broken, setBroken] = useState(false);
  const photoClass = className ?? 'hb-prod-photo';

  if (src && !broken) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className={photoClass}
      />
    );
  }

  const kind: HexBeeArtKind =
    category === 'ghee' || category === 'oil' || category === 'honey' ? category : 'honey';

  return (
    <span
      className="hb-prod-art"
      aria-label={alt}
      role="img"
      dangerouslySetInnerHTML={{ __html: hexbeeProductArt(kind, tint) }}
    />
  );
}
