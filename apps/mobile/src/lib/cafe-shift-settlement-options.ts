/** Preset reasons for late shift close (IST business date). */
export const CAFE_LATE_CLOSE_REASONS: readonly string[] = [
  'Forgot to close at end of shift',
  'Busy rush — closed after service',
  'App or network issue earlier',
  'Shift crossed midnight',
  'Manager asked to keep counter open',
];

/** Preset notes when counted cash ≠ expected drawer. */
export const CAFE_CASH_DIFFERENCE_REASONS: readonly string[] = [
  'Small rounding / missing change',
  'Petty cash paid out (not logged in app)',
  'Wrong change given to customer',
  'Counting mistake — corrected on recount',
  'One bill marked cash by mistake',
];

export function defaultLateCloseReason(): string {
  return CAFE_LATE_CLOSE_REASONS[0];
}

export function defaultCashDifferenceReason(): string {
  return CAFE_CASH_DIFFERENCE_REASONS[0];
}
