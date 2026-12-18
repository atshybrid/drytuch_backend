import type { Metadata, Viewport } from 'next';
import {
  absoluteWorkspaceIconUrl,
  fetchWorkspacePublicConfig,
  resolveWorkspaceSiteUrl,
} from '@/lib/api/server';
import { buildWorkspacePageMetadata } from '@/lib/workspace-seo';

export async function generateMetadata(): Promise<Metadata> {
  const ws = await fetchWorkspacePublicConfig();
  const siteUrl = await resolveWorkspaceSiteUrl(ws);
  const icon = await absoluteWorkspaceIconUrl(ws);
  const slug = ws?.slug?.trim() || 'daxinspace';
  const path = `/rent/${slug}`;
  const meta = buildWorkspacePageMetadata(ws, siteUrl, path, icon);

  return {
    ...meta,
    title: {
      default: meta.title as string,
      template: `%s · ${ws?.propertyName?.trim() || 'DaxinSpace'}`,
    },
    icons: {
      icon: [{ url: icon, type: icon.startsWith('data:') ? 'image/svg+xml' : undefined }],
      shortcut: [{ url: icon }],
      apple: [{ url: icon }],
    },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1E3A5F',
};

export default function WorkspaceRouteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
