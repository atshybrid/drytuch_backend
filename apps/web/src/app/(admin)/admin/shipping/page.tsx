'use client';

import { DelhiveryEcomSettings } from '@/components/admin/delhivery-ecom-settings';

export default function AdminShippingPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1
          className="text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
          style={{ fontFamily: 'var(--font-archivo)' }}
        >
          Shipping
        </h1>
        <p className="text-sm text-muted">
          Delivery charges customers pay, your Delhivery account and pickup address.{' '}
          <a
            className="font-semibold text-forest underline"
            href="https://one.delhivery.com/developer-portal/documents/b2c/"
            target="_blank"
            rel="noreferrer"
          >
            Delhivery help
          </a>
        </p>
      </div>

      <DelhiveryEcomSettings showTiers />
    </div>
  );
}
