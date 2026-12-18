export type KitchenPhase = 'NEW' | 'PREPARING' | 'PARTIAL' | 'READY' | 'SERVED';
export type PickupPhase =
  | 'BILLING'
  | 'QUEUED'
  | 'KITCHEN'
  | 'PARTIAL_READY'
  | 'READY'
  | 'SERVED';

const KITCHEN_LABEL: Record<KitchenPhase, string> = {
  NEW: 'New — prepare',
  PREPARING: 'Preparing',
  PARTIAL: 'Partial ready',
  READY: 'All items ready',
  SERVED: 'Served',
};

const PICKUP_LABEL: Record<PickupPhase, string> = {
  BILLING: 'Billing',
  QUEUED: 'Awaiting kitchen',
  KITCHEN: 'Cooking',
  PARTIAL_READY: 'Some items ready',
  READY: 'Order complete — call token',
  SERVED: 'Delivered',
};

const KITCHEN_COLOR: Record<KitchenPhase, string> = {
  NEW: '#2563eb',
  PREPARING: '#c2410c',
  PARTIAL: '#ca8a04',
  READY: '#15803d',
  SERVED: '#64748b',
};

const PICKUP_COLOR: Record<PickupPhase, string> = {
  BILLING: '#64748b',
  QUEUED: '#6366f1',
  KITCHEN: '#7c3aed',
  PARTIAL_READY: '#ca8a04',
  READY: '#15803d',
  SERVED: '#94a3b8',
};

export function kitchenPhaseLabel(p: string): string {
  return KITCHEN_LABEL[p as KitchenPhase] ?? p;
}

export function pickupPhaseLabel(p: string): string {
  return PICKUP_LABEL[p as PickupPhase] ?? p;
}

export function kitchenPhaseColor(p: string): string {
  return KITCHEN_COLOR[p as KitchenPhase] ?? '#64748b';
}

export function pickupPhaseColor(p: string): string {
  return PICKUP_COLOR[p as PickupPhase] ?? '#64748b';
}

export function formatElapsedMinutes(mins: number | null | undefined): string {
  if (mins == null) return '—';
  if (mins < 1) return '<1 min';
  return `${mins} min`;
}
