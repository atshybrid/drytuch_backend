// apps/web/src/components/shop/hexbee/ProductImage.tsx
// Fixes blank image boxes (broken URL) and badly fitted photos.
// Real photo → object-fit cover. Missing/broken photo → realistic SVG pack (productArt).
'use client';
import { useState } from 'react';
import { honeyArt, gheeArt, oilArt } from './productArt';

type Props = { src?: string | null; alt: string; category?: string; tint?: string; className?: string };

export function ProductImage({ src, alt, category, tint, className }: Props) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className={className}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />
    );
  }
  const svg = category === 'ghee' ? gheeArt(tint) : category === 'oil' ? oilArt(tint) : honeyArt(tint);
  return <span aria-label={alt} role="img" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
