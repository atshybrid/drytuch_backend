import Link from 'next/link';
import {
  absoluteWorkspaceIconUrl,
  fetchWorkspacePublicConfigBySlug,
  resolveWorkspaceSiteUrl,
} from '@/lib/api/server';
import { WorkspacePublicLanding } from '@/components/workspace/workspace-public-landing';
import { buildWorkspaceJsonLd, buildWorkspacePageMetadata } from '@/lib/workspace-seo';
import type { Metadata } from 'next';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchWorkspacePublicConfigBySlug(slug);
  if (!data) {
    return { title: 'Property not found', robots: { index: false } };
  }
  const siteUrl = await resolveWorkspaceSiteUrl(data);
  const icon = await absoluteWorkspaceIconUrl(data);
  const meta = buildWorkspacePageMetadata(data, siteUrl, `/rent/${slug}`, icon);
  return {
    ...meta,
    icons: {
      icon: [{ url: icon, type: icon.startsWith('data:') ? 'image/svg+xml' : undefined }],
      shortcut: [{ url: icon }],
      apple: [{ url: icon }],
    },
  };
}

export default async function PublicRentPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await fetchWorkspacePublicConfigBySlug(slug);

  if (!data) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#06080f] p-6 text-center text-zinc-400">
        <p>Property not found.</p>
        <Link href="/workspace/login" className="text-sm font-medium text-teal-400 underline">
          Admin login
        </Link>
      </div>
    );
  }

  const siteUrl = await resolveWorkspaceSiteUrl(data);
  const jsonLd = buildWorkspaceJsonLd(data, siteUrl, `/rent/${slug}`);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <WorkspacePublicLanding data={data as import('@/components/workspace/workspace-public-landing').WorkspacePublicConfig} />
    </>
  );
}
