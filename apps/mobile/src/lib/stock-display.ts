/** Counter stock list — readable titles and qty labels (not SKU / UOM). */

export function formatBranchStockQty(qty: number): string {
  const n = Math.round(Number(qty) || 0);
  return `${n.toLocaleString('en-IN')} Qty`;
}

export function formatBranchProductDisplayName(
  productName: string,
  opts?: { brandName?: string | null; variantName?: string | null },
): string {
  let n = productName.trim();
  n = n.replace(/^FG-HEX-/i, '').replace(/^FG-/i, '');
  n = n.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) n = productName.trim();
  const brand = opts?.brandName?.trim();
  if (brand && !n.toLowerCase().includes(brand.toLowerCase())) {
    n = `${brand} ${n}`;
  }
  return n
    .split(' ')
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

export function stockThumbHue(variantId: string): number {
  let h = 0;
  for (const c of variantId) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

/** POS / stock — split `Product — 1KG` and strip FG/SKU-style product codes from title. */
export function splitPosCatalogDisplayName(catalogName: string): {
  title: string;
  packLabel?: string;
} {
  const parts = catalogName.split(' — ').map((p) => p.trim()).filter(Boolean);
  const packLabel = parts.length > 1 ? parts[parts.length - 1] : undefined;
  const rawTitle = (parts.length > 1 ? parts.slice(0, -1).join(' — ') : parts[0] ?? catalogName).trim();
  return {
    title: formatBranchProductDisplayName(rawTitle),
    packLabel,
  };
}
