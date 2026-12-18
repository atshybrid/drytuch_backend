import type { Metadata } from 'next';
import ManufacturingAdminChrome from './manufacturing-admin-chrome';

export const metadata: Metadata = {
  title: 'Manufacturing desk',
  robots: { index: false, follow: false },
};

export default function ManufacturingLayout({ children }: { children: React.ReactNode }) {
  return <ManufacturingAdminChrome>{children}</ManufacturingAdminChrome>;
}
