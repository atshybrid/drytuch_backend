import type { CSSProperties } from 'react';
import { formatProductWithBrand } from '@/features/manufacturing/brand-label';

/** Drop FG / SKU prefix from catalog name (DB often stores code in `name`). */
export function cleanFgProductDisplayName(name: string, productCode?: string | null): string {
  let n = name.trim();
  const code = productCode?.trim();
  if (code) {
    const upperName = n.toUpperCase();
    const upperCode = code.toUpperCase();
    if (upperName.startsWith(upperCode)) {
      n = n.slice(code.length).replace(/^[\s\-–—:]+/, '').trim();
    } else {
      const head = upperCode.split(/[-_/]/).slice(0, 3).join('-');
      if (head.length > 4 && upperName.startsWith(head)) {
        n = n.slice(head.length).replace(/^[\s\-–—:]+/, '').trim();
      }
    }
  }
  if (/^FG-[A-Z0-9]+-/i.test(n)) {
    n = n.replace(/^FG-[A-Z0-9]+-/i, '').trim();
  }
  return n || name.trim();
}

/** Supply bill / sales picker — brand + clean name + variant (no product code). */
export function formatSaleProductLabel(
  productName: string,
  variantName: string,
  brandName?: string | null,
  productCode?: string | null,
): string {
  const clean = cleanFgProductDisplayName(productName, productCode);
  const varName = variantName?.trim();
  let base = clean;
  if (varName) {
    const cleanUpper = clean.toUpperCase();
    const varUpper = varName.toUpperCase();
    if (!cleanUpper.endsWith(varUpper) && !cleanUpper.includes(` — ${varUpper}`)) {
      base = `${clean} — ${varName}`;
    }
  }
  return formatProductWithBrand({
    name: base,
    tenantBrandName: brandName ?? null,
  });
}

export type SaleStockTone = 'zero' | 'low' | 'ok';

/** Low = under 3 cases (or under 3 pcs if no case pack). */
export function saleStockTone(stockOnHand: number, unitsPerCase: number): SaleStockTone {
  if (stockOnHand <= 0) return 'zero';
  const cases = unitsPerCase > 0 ? stockOnHand / unitsPerCase : stockOnHand;
  if (cases < 3) return 'low';
  return 'ok';
}

export function saleCatalogOptionAttrs(tone: SaleStockTone): {
  disabled?: boolean;
  style?: CSSProperties;
} {
  if (tone === 'zero') {
    return { disabled: true, style: { color: '#C23B2E' } };
  }
  if (tone === 'low') {
    return { style: { color: '#B9793A', fontWeight: 600 } };
  }
  return {};
}

export function saleStockToneTextClass(tone: SaleStockTone): string {
  if (tone === 'zero') return 'text-red-600 font-semibold';
  if (tone === 'low') return 'text-amber-700 font-semibold';
  return 'text-stone-600';
}
