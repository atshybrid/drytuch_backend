/** Dispatched qty for BSR lines — on-truck = depot leg only when factory split exists. */
export function effectiveBranchStockDispatchedQty(
  line: Record<string, unknown>,
  opts?: { inTransit?: boolean },
): number {
  const requested = Math.max(Number(line.requestedQty ?? line.quantity ?? 0), 0);
  const depot = Math.max(Number(line.depotDispatchQty ?? 0), 0);
  const factory = Math.max(Number(line.factoryDispatchQty ?? 0), 0);
  const dispatchQty = Number(line.dispatchQty ?? NaN);
  if (factory > 0 && depot > 0) return depot;
  if (Number.isFinite(dispatchQty) && dispatchQty > 0 && !(factory > 0 && dispatchQty > depot && depot > 0)) {
    return dispatchQty;
  }
  if (opts?.inTransit && depot <= 0) return 0;
  const quantity = Number(line.quantity ?? NaN);
  if (Number.isFinite(quantity) && quantity > 0 && !opts?.inTransit) return quantity;
  if (depot > 0) return depot;
  if (factory > 0 && requested > 0) return Math.min(requested, factory);
  return requested;
}
