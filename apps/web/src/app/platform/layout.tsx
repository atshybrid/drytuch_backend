import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Gumasta · AI Powered ERP',
  description:
    'Multi-industry ERP — store, salon, cafe, workspace. Sign in with mobile + MPIN or use your business domain.',
};

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-[#08080a]">{children}</div>;
}
