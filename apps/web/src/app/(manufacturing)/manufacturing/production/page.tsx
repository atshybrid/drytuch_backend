import { redirect } from 'next/navigation';

/**
 * Legacy generic work-order wizard (raw lot → reserve → run → FG).
 * Vedic Hivery uses Can → tank → seal → Packing instead — see /manufacturing/operations.
 */
export default function ManufacturingProductionLegacyRedirect() {
  redirect('/manufacturing/operations');
}
