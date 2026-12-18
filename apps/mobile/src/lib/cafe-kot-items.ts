export type KotItemRow = { name: string; qty: number; readyQty?: number };

export function parseKotItemsFromJson(raw: unknown): KotItemRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((i: Record<string, unknown>) => {
    const qty = Math.max(1, Number(i.qty ?? i.quantity ?? 1));
    const readyQty = Math.min(qty, Math.max(0, Number(i.readyQty ?? 0)));
    return {
      name: String(i.name ?? i.itemName ?? 'Item'),
      qty,
      readyQty,
    };
  });
}
