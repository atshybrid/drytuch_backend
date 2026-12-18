'use client';

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

const CHECK_EVERY_MS = 10 * 60 * 1000;

/** Hash of the Next.js webpack runtime this tab is running (changes on every deploy). */
function runtimeId(html: string | Document): string | null {
  const src =
    typeof html === 'string'
      ? /\/_next\/static\/chunks\/webpack-([a-f0-9]+)\.js/.exec(html)?.[1]
      : Array.from(html.scripts)
          .map((s) => /\/_next\/static\/chunks\/webpack-([a-f0-9]+)\.js/.exec(s.src)?.[1])
          .find(Boolean);
  return src ?? null;
}

/**
 * A home-screen admin app can stay open for days and keep running old code after a deploy.
 * When the app comes back to the screen (and every 10 min) compare our build with the server's
 * and offer a one-tap update. No silent reload, so a half-filled form is never lost.
 */
export function AdminUpdateBanner() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const mine = runtimeId(document);
    if (!mine) return; // dev server: no hashed runtime
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const res = await fetch(window.location.pathname, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const live = res.ok ? runtimeId(await res.text()) : null;
        if (live && live !== mine) setStale(true);
      } catch {
        /* offline: try again later */
      } finally {
        busy = false;
      }
    };
    const onVisible = () => void check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = window.setInterval(onVisible, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.clearInterval(timer);
    };
  }, []);

  if (!stale) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[200] flex items-center justify-center gap-3 bg-[var(--nc-ink,#181614)] px-4 pb-2.5 pt-[calc(10px+env(safe-area-inset-top))] text-sm text-[var(--nc-paper,#faf9f6)] shadow-lg"
    >
      <span>New version ready</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--nc-ochre,#c8923c)] px-3.5 py-1.5 font-semibold text-[var(--nc-ink,#181614)]"
      >
        <RefreshCw size={14} aria-hidden />
        Update
      </button>
    </div>
  );
}
