import { redirect } from 'next/navigation';

/** Legacy URL — each report now has its own sidebar entry. */
export default function LegacyTablesReportPage() {
  redirect('/manufacturing/reports');
}
