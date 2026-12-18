import type { InboundTab } from '../../../components/branch-stock-inbound-ui';
import type { StockRequest } from './stock-types';

const TRANSIT_TRANSFER_STATUSES = new Set(['DISPATCHED', 'IN_TRANSIT']);

/** In transit to outlet = depot→branch ST. Plant→depot leg is tracked separately. */
export function isStockRequestInTransit(
  r: Pick<StockRequest, 'status' | 'stockTransferStatus'>,
): boolean {
  if (r.status === 'DISPATCHED') return true;
  if (
    r.status === 'APPROVED' &&
    r.stockTransferStatus &&
    TRANSIT_TRANSFER_STATUSES.has(r.stockTransferStatus)
  ) {
    return true;
  }
  return false;
}

export function icPlantLegInTransit(
  r: Pick<StockRequest, 'status' | 'icPlantTransferStatus' | 'linkedInterCompanyPo'>,
): boolean {
  if (r.status !== 'APPROVED' || !r.linkedInterCompanyPo) return false;
  const st = r.icPlantTransferStatus;
  return Boolean(st && TRANSIT_TRANSFER_STATUSES.has(st));
}

export function icPlantLegAtDepot(
  r: Pick<StockRequest, 'status' | 'icPlantTransferStatus' | 'linkedInterCompanyPo'>,
): boolean {
  return r.status === 'APPROVED' && Boolean(r.linkedInterCompanyPo) && r.icPlantTransferStatus === 'RECEIVED';
}

export function inboundTabForRequest(r: StockRequest): InboundTab {
  if (isStockRequestInTransit(r)) return 'transit';
  if (r.status === 'RECEIVED' || r.status === 'REJECTED') return 'completed';
  return 'pending';
}

export function canReceiveBranchStockRequest(r: StockRequest): boolean {
  if (r.status === 'REJECTED') return false;
  if (r.status === 'RECEIVED') {
    if (r.receiveReceipt?.partialFulfillment) return isStockRequestInTransit(r);
    return false;
  }
  return isStockRequestInTransit(r);
}
