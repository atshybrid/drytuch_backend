import type { IcPoPrefillLine } from '@/features/manufacturing/ic-po-plant-workflow';

export type IcPoLinkedTransfer = {
  id: string;
  transferNo: string;
  status: string;
};

export type IcPoPlantOrder = {
  id: string;
  poNo: string;
  status: string;
  buyerLegalEntityId?: string | null;
  warehouseId: string;
  orderDate?: string;
  totalAmount?: number;
  notes?: string | null;
  plantBilled?: boolean;
  plantBillNo?: string;
  linkedTransfer?: IcPoLinkedTransfer;
  lines?: IcPoPrefillLine[];
};

export type IcPoPlantStage = 'po' | 'bill' | 'dispatch' | 'inward' | 'done';

export type IcPoPlantWorkflow = {
  orderedUnits: number;
  billedUnits: number;
  dispatchedUnits: number;
  inwardUnits: number;
  value: number;
  hasZeroRates: boolean;
  /** What the plant should do next (null = gate auto-dispatch, child inward, or complete). */
  plantAction: 'bill' | null;
  /** Human label for queue sorting. */
  queueLabel: string;
  stage: IcPoPlantStage;
  progressPct: number;
};

function sumLines(lines: IcPoPrefillLine[], pick: (l: IcPoPrefillLine) => number) {
  return lines.reduce((s, l) => s + pick(l), 0);
}

export function buildIcPoPlantWorkflow(po: IcPoPlantOrder): IcPoPlantWorkflow {
  const lines = po.lines ?? [];
  const orderedUnits = sumLines(lines, (l) => l.quantityOrdered);
  const billedUnits = sumLines(lines, (l) => l.quantityPlantBilled ?? 0);
  const dispatchedUnits = sumLines(lines, (l) => l.quantityPlantDispatched ?? 0);
  const inwardUnits = sumLines(lines, (l) => l.quantityReceived);
  const lineValue = lines.reduce((s, l) => s + l.quantityOrdered * (l.rate || 0), 0);
  const value = lineValue > 0 ? lineValue : Number(po.totalAmount ?? 0);
  const hasZeroRates = lines.length > 0 && lines.every((l) => !l.rate);

  let stage: IcPoPlantStage = 'po';
  let plantAction: 'bill' | null = null;
  let queueLabel = 'Review';

  if (orderedUnits > 0 && inwardUnits >= orderedUnits) {
    stage = 'done';
    queueLabel = 'Complete';
  } else if (dispatchedUnits > 0 && inwardUnits < orderedUnits) {
    stage = 'inward';
    queueLabel = 'Waiting — child inward';
  } else if (billedUnits > 0 && dispatchedUnits < billedUnits) {
    stage = 'dispatch';
    plantAction = null;
    queueLabel = 'Gate exit → auto to depot';
  } else if (billedUnits < orderedUnits) {
    stage = 'bill';
    plantAction = 'bill';
    queueLabel = 'Convert PO → internal sale';
  } else if (billedUnits >= orderedUnits && dispatchedUnits < orderedUnits) {
    stage = 'dispatch';
    plantAction = null;
    queueLabel = 'Gate exit → auto to depot';
  } else {
    stage = 'po';
    queueLabel = 'Awaiting plant';
  }

  const progressPct =
    orderedUnits > 0 ? Math.min(100, Math.round((inwardUnits / orderedUnits) * 100)) : 0;

  return {
    orderedUnits,
    billedUnits,
    dispatchedUnits,
    inwardUnits,
    value,
    hasZeroRates,
    plantAction,
    queueLabel,
    stage,
    progressPct,
  };
}

export function isIcPoOpenForPlant(status: string) {
  return ['APPROVED', 'PARTIAL', 'DRAFT', 'PENDING_L1'].includes(status);
}

export function formatIcPoMoney(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}
