import { redirect } from 'next/navigation';

/** Legacy path — factory PO lives under Purchases. */
export default function LegacyFactoryPoRedirect() {
  redirect('/manufacturing/trade/child/purchases?tab=create');
}
