import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Monorepo: trace files from repo root so standalone includes workspace deps
  outputFileTracingRoot: path.join(__dirname, '../..'),
  // RN (apps/mobile) pulls @types/react@18 alongside web's @types/react@19 — false JSX errors
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    // Server-side proxy target — Nest API (never point at Next on :3000)
    const api =
      process.env.API_PROXY_TARGET ??
      process.env.NEXT_PUBLIC_API_URL ??
      'http://127.0.0.1:3000';
    return [
      {
        source: '/api/:path*',
        destination: `${api}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${api}/uploads/:path*`,
      },
    ];
  },
  images: {
    // Arbitrary product/banner URLs from admin — use SafeImage (native img) for those.
    // Keep a few common hosts for any remaining next/image usage.
    remotePatterns: [
      // Bunny CDN (all uploaded images/videos)
      { protocol: 'https', hostname: '*.b-cdn.net', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'plus.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'drytuch.com', pathname: '/**' },
      { protocol: 'https', hostname: 'www.drytuch.com', pathname: '/**' },
      { protocol: 'https', hostname: 'shop.drytuch.com', pathname: '/**' },
      { protocol: 'https', hostname: 'api.gumasta.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'gumasta.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'nishcrafts.in', pathname: '/**' },
      { protocol: 'https', hostname: 'www.nishcrafts.in', pathname: '/**' },
      { protocol: 'https', hostname: 'nishcrafts.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'amragrofoods.com', pathname: '/**' },
      { protocol: 'https', hostname: 'www.amragrofoods.com', pathname: '/**' },
      { protocol: 'https', hostname: 'amragrofoods.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'spa.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'cafe.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'daxinspace.com', pathname: '/**' },
      { protocol: 'https', hostname: 'www.daxinspace.com', pathname: '/**' },
      { protocol: 'https', hostname: 'rentworkspace.amoghnya.in', pathname: '/**' },
      { protocol: 'https', hostname: 'cofoods.amoghnya.in', pathname: '/**' },
      { protocol: 'http', hostname: 'localhost', pathname: '/**' },
      { protocol: 'http', hostname: '127.0.0.1', pathname: '/**' },
    ],
  },
};

export default nextConfig;
