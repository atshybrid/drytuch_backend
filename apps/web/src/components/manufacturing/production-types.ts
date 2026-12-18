export type MaterialLine = {
  componentProductId: string;
  code: string;
  name: string;
  stage: 'PROCESS' | 'PACKAGING';
  qtyPerUnit: number;
  scrapPct: number;
  requiredQty: number;
  availableQty: number;
  reservedQty: number;
  shortfall: number;
  sufficient: boolean;
  lots: Array<{ lotNo: string; quantityRemaining: number }>;
  reservations: Array<{ lotNo: string; quantity: number }>;
};

export type ProductionWizardStep =
  | 'output'
  | 'honey'
  | 'packaging'
  | 'reserve'
  | 'run'
  | 'finish'
  | 'done';

export function wizardStepFromStatus(status: string): ProductionWizardStep {
  switch (status) {
    case 'DRAFT':
      return 'reserve';
    case 'RELEASED':
      return 'run';
    case 'IN_PROGRESS':
      return 'finish';
    case 'COMPLETED':
      return 'done';
    default:
      return 'output';
  }
}

export function maxReachableStep(status: string): ProductionWizardStep {
  switch (status) {
    case 'DRAFT':
      return 'reserve';
    case 'RELEASED':
      return 'run';
    case 'IN_PROGRESS':
      return 'finish';
    case 'COMPLETED':
      return 'done';
    default:
      return 'finish';
  }
}
