import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: {
    default: 'GlowSpa Desk',
    template: '%s · GlowSpa',
  },
  description: 'Spa & Salon front desk — appointments, GST billing, customer CMS.',
  applicationName: 'GlowSpa',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GlowSpa',
  },
  manifest: '/glowspa-manifest.webmanifest',
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
  other: { 'mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#1F4D3A',
};

export default function SalonRouteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
