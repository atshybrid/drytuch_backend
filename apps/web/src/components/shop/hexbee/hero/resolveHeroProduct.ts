import type { HexBeeCatalogProduct } from '../map-product';
import type { HeroStoryKey } from './heroConstants';

export function productForStory(
  products: HexBeeCatalogProduct[],
  key: HeroStoryKey,
  variantIndex: number,
): HexBeeCatalogProduct | null {
  const byCat = products.filter((p) => p.cat === key);
  if (byCat.length === 0) {
    return products[0] ?? null;
  }
  return byCat[variantIndex] ?? byCat[0];
}
