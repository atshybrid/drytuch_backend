import { formatInr } from '@/lib/utils';
import type { HexBeeCatalogProduct } from './map-product';

export function Price({ product: p }: { product: Pick<HexBeeCatalogProduct, 'price' | 'compareAt' | 'off'> }) {
  return (
    <span className="hb-price">
      <b>{formatInr(p.price)}</b>
      {p.compareAt ? (
        <>
          <s>{formatInr(p.compareAt)}</s>
          <em>{p.off}% off</em>
        </>
      ) : null}
    </span>
  );
}
