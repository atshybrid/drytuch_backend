import { redirect } from 'next/navigation';

/** Legacy duplicate of /manufacturing/sales/new — use New sale (HQ) in sidebar. */
export default function SalesCreateLegacyRedirect() {
  redirect('/manufacturing/sales/new');
}
