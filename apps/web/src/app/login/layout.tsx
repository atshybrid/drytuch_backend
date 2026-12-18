import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign in · Gumasta',
  description: 'Gumasta AI Powered ERP — sign in with email or mobile + MPIN.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-[#08080a]">{children}</div>;
}
