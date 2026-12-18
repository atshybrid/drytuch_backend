import type { PgSettings } from '../_lib/types';
import { maskClientId } from './ui';

function Stat({
  k,
  v,
  sub,
  h,
}: {
  k: string;
  v: string;
  sub: string;
  h: 'ok' | 'warn' | 'bad' | 'muted';
}) {
  const c = { ok: 'text-emerald-600', warn: 'text-amber-600', bad: 'text-red-600', muted: 'text-slate-500' }[h];
  return (
    <div className="min-w-0 border-b border-slate-200 px-4 py-3.5 last:border-0 lg:border-b-0 lg:border-r dark:border-slate-800">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k}</p>
      <p className={`mt-1 flex items-center gap-2 font-semibold ${c}`}>
        <span className="h-2 w-2 rounded-full bg-current" />
        {v}
      </p>
      <p className="truncate font-mono text-xs text-slate-500">{sub}</p>
    </div>
  );
}

export function StatusStrip({
  settings,
  sandboxSameAsProd,
}: {
  settings: PgSettings;
  sandboxSameAsProd: boolean;
}) {
  const s = settings;
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
      <Stat
        k="Production keys"
        h={s.production.status}
        v={s.production.status === 'ok' ? 'Accepted' : 'Check keys'}
        sub={`ID ${maskClientId(s.production.clientId || '—')}`}
      />
      <Stat
        k="Webhook"
        h={s.webhookLastHit ? 'ok' : 'warn'}
        v={s.webhookLastHit ? 'Receiving' : 'No hits yet'}
        sub={s.webhookLastHit ? `Last hit ${s.webhookLastHit}` : 'Add URL in Cashfree'}
      />
      <Stat
        k="S2S dynamic QR"
        h={s.s2sApproved ? 'ok' : 'warn'}
        v={s.s2sApproved ? 'Enabled' : 'Awaiting approval'}
        sub={s.s2sApproved ? 'Order Pay on' : 'Order Pay not enabled'}
      />
      <Stat
        k="Sandbox keys"
        h={sandboxSameAsProd ? 'bad' : s.sandbox.status}
        v={sandboxSameAsProd ? 'Needs fix' : 'Ready'}
        sub={sandboxSameAsProd ? 'Same ID as production' : 'Test ID set'}
      />
    </div>
  );
}
