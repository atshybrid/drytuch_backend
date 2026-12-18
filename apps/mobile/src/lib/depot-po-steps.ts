export type PoProgressStep = 'ordered' | 'approved' | 'dispatched' | 'received';

export type PoLineQty = { quantityOrdered: number; quantityReceived: number };

export type PoProgressOpts = {
  transferStatus?: string | null;
  /** Plant posted internal sale (SB bill) to child company. */
  plantBilled?: boolean;
};

export function poProgressFlags(status: string, lines?: PoLineQty[], opts?: PoProgressOpts) {
  const s = String(status).toUpperCase();
  const ts = opts?.transferStatus?.toUpperCase() ?? '';
  const transferDispatched =
    ts === 'DISPATCHED' || ts === 'IN_TRANSIT' || ts === 'RECEIVED';
  const transferReceived = ts === 'RECEIVED';

  const orderedUnits = (lines ?? []).reduce((n, l) => n + l.quantityOrdered, 0);
  const inward = (lines ?? []).reduce((n, l) => n + l.quantityReceived, 0);
  const ordered = true;
  const approved = ['APPROVED', 'PARTIAL', 'RECEIVED', 'PENDING_L1'].includes(s);
  const dispatched =
    transferDispatched || Boolean(opts?.plantBilled) || s === 'PARTIAL' || inward > 0 || s === 'RECEIVED';
  const received =
    transferReceived ||
    s === 'RECEIVED' ||
    (orderedUnits > 0 && inward >= orderedUnits);
  return { ordered, approved, dispatched, received, inward, orderedUnits };
}

export function poActiveStep(flags: ReturnType<typeof poProgressFlags>): PoProgressStep {
  if (flags.received) return 'received';
  if (flags.dispatched) return 'dispatched';
  if (flags.approved) return 'approved';
  return 'ordered';
}

export type PoStatusTone = 'wait' | 'arrived' | 'done' | 'neutral' | 'billed';

export function poStatusLabel(
  status: string,
  lines?: PoLineQty[],
  opts?: PoProgressOpts & { arrivedAtDepot?: boolean },
) {
  const flags = poProgressFlags(status, lines, opts);
  const { inward, orderedUnits, received } = flags;
  if (received) return 'Received';
  if (inward > 0 && inward < orderedUnits) return 'Partly received';
  if (opts?.arrivedAtDepot || opts?.transferStatus === 'DISPATCHED' || opts?.transferStatus === 'IN_TRANSIT') {
    return 'Arrived — record inward';
  }
  if (opts?.plantBilled) return 'Plant billed — awaiting transfer';
  if (flags.approved) return 'Awaiting plant dispatch';
  return status;
}

export function poStatusTone(
  status: string,
  lines?: PoLineQty[],
  opts?: PoProgressOpts & { arrivedAtDepot?: boolean },
): PoStatusTone {
  const label = poStatusLabel(status, lines, opts);
  if (label === 'Received') return 'done';
  if (label.startsWith('Arrived')) return 'arrived';
  if (label.startsWith('Plant billed')) return 'billed';
  if (label === 'Awaiting plant dispatch') return 'wait';
  return 'neutral';
}
