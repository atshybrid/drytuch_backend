'use client';

import type { ReactNode } from 'react';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';

export function WebFormPage({
  title,
  subtitle,
  eyebrow,
  breadcrumb,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  breadcrumb?: Array<{ label: string; href?: string }>;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <MfgPageHeader
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
        breadcrumb={breadcrumb}
        action={action}
      />
      {children}
    </div>
  );
}
