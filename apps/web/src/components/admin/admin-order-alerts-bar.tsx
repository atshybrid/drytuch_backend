'use client';

import Link from 'next/link';
import { Bell, BellRing, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAdminOrderAlertsContext } from '@/components/admin/admin-order-alerts-provider';

export function AdminOrderAlertsBar() {
  const {
    enabled,
    setEnabled,
    sound,
    setSound,
    browserOk,
    unpaidCount,
    toPackCount,
    enableBrowserNotifications,
  } = useAdminOrderAlertsContext();

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-forest/10 bg-white/70 px-3 py-2.5 shadow-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        {unpaidCount > 0 ? (
          <Link
            href="/admin/orders?queue=unpaid"
            className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950 ring-1 ring-amber-200/80"
          >
            {unpaidCount} unpaid
          </Link>
        ) : null}
        {toPackCount > 0 ? (
          <Link
            href="/admin/orders?queue=to_pack"
            className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900 ring-1 ring-blue-200/80"
          >
            {toPackCount} to pack
          </Link>
        ) : null}
        {!unpaidCount && !toPackCount ? (
          <span className="text-xs text-muted">Live order alerts · any admin page</span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSound(!sound)}
          className={cn(
            'inline-flex size-9 items-center justify-center rounded-xl border transition',
            sound ? 'border-forest/15 text-forest' : 'border-forest/10 text-muted',
          )}
          aria-label={sound ? 'Mute alert sound' : 'Enable alert sound'}
        >
          {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
        <button
          type="button"
          onClick={() =>
            enabled && browserOk ? setEnabled(false) : void enableBrowserNotifications()
          }
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition',
            enabled && browserOk
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-forest/15 bg-white text-forest',
          )}
        >
          {enabled && browserOk ? <BellRing size={14} /> : <Bell size={14} />}
          {enabled && browserOk ? 'Alerts on' : 'Enable alerts'}
        </button>
      </div>
    </div>
  );
}
