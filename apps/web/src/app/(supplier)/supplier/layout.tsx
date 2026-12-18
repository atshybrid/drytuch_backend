'use client';

import { usePathname } from 'next/navigation';

export default function SupplierLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === '/supplier/login';
  return <>{children}</>;
}
