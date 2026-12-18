'use client';

import { MobileDesktopFallback } from '@/components/mobile/MobileDesktopFallback';
import { MobileShell } from '@/components/mobile/MobileShell';

export function MobileRouteStub({
  title,
  subtitle,
  description,
  desktopHref,
  backHref = '/m/manufacturing',
}: {
  title: string;
  subtitle?: string;
  description: string;
  desktopHref: string;
  backHref?: string;
}) {
  return (
    <MobileShell title={title} subtitle={subtitle} backHref={backHref}>
      <MobileDesktopFallback title={title} description={description} desktopHref={desktopHref} />
    </MobileShell>
  );
}
