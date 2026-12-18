import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Manufacturing mobile',
  robots: { index: false, follow: false },
  manifest: '/mfg-manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Mfg HRM',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#047857',
};

export default function ManufacturingMobileRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
