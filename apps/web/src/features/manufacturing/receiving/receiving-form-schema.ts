import type { HoneyCanDraft, PackReceiveLine } from './receiving.types';
import { effectiveNetKg } from './receiving.utils';

export function validateHoneyCans(cans: HoneyCanDraft[]): string | null {
  if (!cans.length) return 'No cans to receive';
  const invalid = cans.find((c) => !c.weighed || effectiveNetKg(c) <= 0 || Number(c.ratePerKg) < 0);
  if (invalid) return 'Weigh every can with net weight > 0 and a valid rate';
  return null;
}

export function validatePackLines(lines: PackReceiveLine[]): string | null {
  const active = lines.filter((l) => Number(l.receiveNow) > 0 || Number(l.acceptedQty) > 0);
  if (!active.length) return 'Enter quantity to receive for at least one line';
  for (const line of lines) {
    const qty = Number(line.receiveNow || line.acceptedQty);
    if (qty < 0) return `Quantity cannot be negative for ${line.productName}`;
    if (Number(line.rate) < 0) return `Rate cannot be negative for ${line.productName}`;
  }
  return null;
}

export function validateReceiveDate(date: string): string | null {
  if (!date) return 'GRN date is required';
  return null;
}
