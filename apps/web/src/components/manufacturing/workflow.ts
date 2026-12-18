/** Plant manufacturing flow — raw material through finished goods */
export const MANUFACTURING_FLOW = [
  {
    id: 'setup',
    step: 1,
    title: 'Company & GST',
    hint: 'Legal entity, GSTIN, warehouse — one-time setup',
    href: '/manufacturing/setup',
  },
  {
    id: 'po',
    step: 2,
    title: 'Purchase order',
    hint: 'Order raw material from supplier with quantities & rates',
    href: '/manufacturing/purchase-orders',
  },
  {
    id: 'receive',
    step: 3,
    title: 'Receive & weigh',
    hint: 'Gate entry → gross/tare/net → create GRN',
    href: '/manufacturing/receiving',
  },
  {
    id: 'qc',
    step: 4,
    title: 'QC release',
    hint: 'Quarantine lots → pass/fail → available stock',
    href: '/manufacturing/quality',
  },
  {
    id: 'tank',
    step: 5,
    title: 'Can → tank',
    hint: 'Pour QC honey into tanks, seal lot with sticker',
    href: '/manufacturing/processing',
  },
  {
    id: 'pack',
    step: 6,
    title: 'Packing & FG',
    hint: 'Pack sealed tank lot into bottles — posts FG stock',
    href: '/manufacturing/packing',
  },
  {
    id: 'fg',
    step: 7,
    title: 'FG batches',
    hint: 'Sealed lots, batch codes, traceability',
    href: '/manufacturing/batches',
  },
] as const;

/** Trade & distribution flow — after finished goods leave the plant */
export const TRADE_FLOW = [
  {
    id: 'fg-stock',
    step: 1,
    title: 'FG stock',
    hint: 'Finished goods on hand at factory / depot',
    href: '/manufacturing/inventory?kind=FINISHED_GOOD',
  },
  {
    id: 'transfer',
    step: 2,
    title: 'Stock transfer',
    hint: 'Move FG from factory to a sales branch',
    href: '/manufacturing/stock-transfers',
  },
  {
    id: 'branch-req',
    step: 3,
    title: 'Branch request',
    hint: 'Outlet asks HQ for stock — approve & dispatch',
    href: '/manufacturing/trade/child/branches',
  },
  {
    id: 'branch-rcv',
    step: 4,
    title: 'Branch receive',
    hint: 'Outlet confirms goods received into branch stock',
    href: '/manufacturing/branches',
  },
  {
    id: 'sale',
    step: 5,
    title: 'Counter sale',
    hint: 'Bill customer at branch or HQ counter',
    href: '/manufacturing/sales/new',
  },
  {
    id: 'cash',
    step: 6,
    title: 'Cash & ledger',
    hint: 'Day book, partner dues, branch cash',
    href: '/manufacturing/accounts/day-book',
  },
  {
    id: 'gst',
    step: 7,
    title: 'GST & reports',
    hint: 'Returns, e-way, export registers',
    href: '/manufacturing/gst',
  },
] as const;

/** @deprecated Use MANUFACTURING_FLOW — kept for gradual migration */
export const INDUSTRIAL_FLOW = MANUFACTURING_FLOW;

export const WO_EXECUTION_STEPS = [
  { id: 'draft', label: 'Plan', desc: 'Work order created with target qty' },
  { id: 'released', label: 'Reserve', desc: 'FIFO raw lots reserved from available stock' },
  { id: 'in_progress', label: 'Run', desc: 'Production in progress on shop floor' },
  { id: 'completed', label: 'Complete', desc: 'Consume raw, receive FG batch + genealogy' },
] as const;

export function woStepIndex(status: string): number {
  switch (status) {
    case 'DRAFT':
      return 0;
    case 'RELEASED':
      return 1;
    case 'IN_PROGRESS':
      return 2;
    case 'COMPLETED':
      return 3;
    case 'CANCELLED':
      return -1;
    default:
      return 0;
  }
}

export function woNextAction(status: string): {
  key: string;
  label: string;
  hint: string;
} | null {
  switch (status) {
    case 'DRAFT':
      return {
        key: 'release',
        label: 'Release & reserve materials',
        hint: 'Checks BOM and reserves available raw lots (FIFO)',
      };
    case 'RELEASED':
      return {
        key: 'start',
        label: 'Start production',
        hint: 'Marks order in progress on the floor',
      };
    case 'IN_PROGRESS':
      return {
        key: 'complete',
        label: 'Complete batch',
        hint: 'Posts consumption, creates FG batch, updates stock',
      };
    default:
      return null;
  }
}
