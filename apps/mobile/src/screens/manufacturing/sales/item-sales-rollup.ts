export type ItemSalesBillLine = {
  variantId?: string;
  productName?: string;
  variantName?: string | null;
  brandName?: string | null;
  imageUrl?: string | null;
  quantity?: number;
  lineTotal?: number;
  taxableAmount?: number;
};

export type ItemSalesRow = {
  variantId: string;
  productName: string;
  variantName: string;
  brandName: string;
  imageUrl?: string;
  qty: number;
  amount: number;
};

export type BrandSalesRow = {
  brandKey: string;
  brandName: string;
  qty: number;
  amount: number;
  skuCount: number;
};

const NO_BRAND = 'Unbranded';

export function rollupItemSalesFromBills(
  bills: Array<{ lines?: ItemSalesBillLine[] }>,
): { items: ItemSalesRow[]; brands: BrandSalesRow[] } {
  const itemMap = new Map<string, ItemSalesRow>();
  for (const bill of bills) {
    for (const line of bill.lines ?? []) {
      const variantId = line.variantId ? String(line.variantId) : '';
      const key = variantId || String(line.productName ?? 'unknown');
      const prev = itemMap.get(key) ?? {
        variantId: key,
        productName: String(line.productName ?? 'Product'),
        variantName: line.variantName ? String(line.variantName) : '',
        brandName: line.brandName?.trim() || NO_BRAND,
        imageUrl: line.imageUrl ? String(line.imageUrl) : undefined,
        qty: 0,
        amount: 0,
      };
      if (line.variantName && !prev.variantName) prev.variantName = String(line.variantName);
      if (line.brandName?.trim()) prev.brandName = line.brandName.trim();
      if (line.imageUrl && !prev.imageUrl) prev.imageUrl = String(line.imageUrl);
      if (line.productName) prev.productName = String(line.productName);
      prev.qty += Number(line.quantity ?? 0);
      prev.amount += Number(line.lineTotal ?? line.taxableAmount ?? 0);
      itemMap.set(key, prev);
    }
  }

  const items = [...itemMap.values()].sort((a, b) => b.amount - a.amount);
  const brandMap = new Map<string, BrandSalesRow>();
  for (const item of items) {
    const brandKey = item.brandName || NO_BRAND;
    const row = brandMap.get(brandKey) ?? {
      brandKey,
      brandName: item.brandName || NO_BRAND,
      qty: 0,
      amount: 0,
      skuCount: 0,
    };
    row.qty += item.qty;
    row.amount += item.amount;
    row.skuCount += 1;
    brandMap.set(brandKey, row);
  }
  const brands = [...brandMap.values()].sort((a, b) => b.amount - a.amount);
  return { items, brands };
}
