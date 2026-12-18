'use client';

import { useState } from 'react';
import type { PgSettings } from '../_lib/types';
import { Card, Switch, TabBtn } from './ui';
import { KeyForm } from './KeyForm';

export function KeysCard({
  settings,
  sandboxSameAsProd,
  onPatchOneAccount,
  onSandboxIdChange,
  onFlash,
}: {
  settings: PgSettings;
  sandboxSameAsProd: boolean;
  onPatchOneAccount: (v: boolean) => void;
  onSandboxIdChange: (id: string) => void;
  onFlash: (m: string) => void;
}) {
  const [tab, setTab] = useState<'production' | 'sandbox' | 'company'>('production');
  const s = settings;

  return (
    <Card
      title="Cashfree keys"
      hint="Cashfree → Payment Gateway → Developers → API Keys. Not Payouts or Secure ID."
    >
      <label className="mb-4 flex gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
        <Switch
          checked={s.oneAccountForAll}
          onChange={(v) => {
            onPatchOneAccount(v);
            if (v && tab === 'company') setTab('production');
          }}
        />
        <span>
          <b>One Cashfree account for all GST companies</b>
          <span className="block text-xs text-slate-500">
            {s.oneAccountForAll
              ? 'Every branch uses these factory keys.'
              : 'Each GST company can have its own keys. Missing ones fall back to factory keys.'}
          </span>
        </span>
      </label>

      <div className="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800">
        <TabBtn on={tab === 'production'} onClick={() => setTab('production')} h="ok">
          Production
        </TabBtn>
        <TabBtn
          on={tab === 'sandbox'}
          onClick={() => setTab('sandbox')}
          h={sandboxSameAsProd ? 'bad' : 'ok'}
        >
          Sandbox (test)
        </TabBtn>
        {!s.oneAccountForAll ? (
          <TabBtn on={tab === 'company'} onClick={() => setTab('company')}>
            Per company
          </TabBtn>
        ) : null}
      </div>

      {tab === 'production' ? (
        <KeyForm env="production" settings={s} webhook onSaved={onFlash} />
      ) : null}
      {tab === 'sandbox' ? (
        <KeyForm
          env="sandbox"
          settings={s}
          sameAsProd={sandboxSameAsProd}
          onSaved={onFlash}
          onIdChange={onSandboxIdChange}
        />
      ) : null}
      {tab === 'company' ? (
        <ul className="divide-y divide-slate-200 rounded-xl bg-slate-50 dark:divide-slate-800 dark:bg-slate-800/60">
          {s.companies.map((c) => (
            <li key={c.id} className="flex items-center justify-between px-3 py-2.5">
              <div>
                <p className="font-semibold">{c.name}</p>
                <p className="text-xs text-slate-500">{c.hasOwnKeys ? 'Own keys' : 'Uses factory keys'}</p>
              </div>
              <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                {c.hasOwnKeys ? 'Edit in ERP org setup' : 'Add via org setup'}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <details className="mt-4 border-t border-dashed border-slate-200 pt-3 text-[13px] text-slate-500 dark:border-slate-800">
        <summary className="cursor-pointer font-semibold text-slate-800 dark:text-slate-200">
          &quot;Authentication failed&quot; on mobile?
        </summary>
        <ol className="mt-2 list-decimal pl-5">
          <li>
            Open Cashfree dashboard, switch to <b>Test</b> mode.
          </li>
          <li>Developers → API Keys → Generate new keys.</li>
          <li>Paste in the Sandbox tab and press Verify.</li>
        </ol>
      </details>
    </Card>
  );
}
