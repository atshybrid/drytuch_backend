'use client';

import { useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { putPgRazorpayKeys, verifyPgRazorpayKeys } from '../_lib/api';
import type { RazorpayCompanyKey, RazorpayPgState } from '../_lib/types';
import { Card, Field, Switch, TabBtn, pgBtnClass, pgBtnPriClass, pgInputClass } from './ui';

function RazorpayKeyFields({
  initialKeyId,
  secretStored,
  webhookSecretStored,
  companyId,
  showWebhook,
  webhookUrl,
  onSaved,
}: {
  initialKeyId: string;
  secretStored: boolean;
  webhookSecretStored?: boolean;
  companyId?: string;
  showWebhook?: boolean;
  webhookUrl?: string;
  onSaved: (msg: string) => void;
}) {
  const [keyId, setKeyId] = useState(initialKeyId);
  const [secret, setSecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [editSecret, setEditSecret] = useState(!secretStored);
  const [editWebhook, setEditWebhook] = useState(!webhookSecretStored);
  const [busy, setBusy] = useState(false);
  const mode = keyId.startsWith('rzp_live_') ? 'Live' : keyId.startsWith('rzp_test_') ? 'Test' : '';

  const save = async () => {
    setBusy(true);
    try {
      await putPgRazorpayKeys({
        keyId,
        ...(secret.trim() ? { keySecret: secret.trim() } : {}),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        ...(companyId ? { companyId } : {}),
      });
      setSecret('');
      setWebhookSecret('');
      setEditSecret(false);
      setEditWebhook(false);
      onSaved(companyId ? 'Child company Razorpay keys saved' : 'Factory Razorpay keys saved');
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      const r = await verifyPgRazorpayKeys(companyId);
      onSaved(r.ok ? r.message ?? 'Razorpay accepted these keys' : `Razorpay rejected: ${r.message ?? 'authentication failed'}`);
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : 'Verify failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3.5">
      <Field label="Key ID" tag={mode || undefined}>
        <input
          className={pgInputClass}
          value={keyId}
          onChange={(e) => setKeyId(e.target.value.trim())}
          placeholder="rzp_live_… or rzp_test_…"
          autoComplete="off"
        />
      </Field>
      <Field
        label="Key secret"
        action={!editSecret ? { label: 'Replace', onClick: () => setEditSecret(true) } : undefined}
      >
        {editSecret ? (
          <input
            className={pgInputClass}
            type="password"
            placeholder="rzp_live_secret / rzp_test_secret"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            autoComplete="new-password"
          />
        ) : (
          <input className={pgInputClass} readOnly value="Stored on server · ••••••••" />
        )}
      </Field>
      {showWebhook ? (
        <>
          <Field
            label="Webhook secret"
            sub="optional · Razorpay Dashboard → Webhooks"
            action={!editWebhook ? { label: 'Replace', onClick: () => setEditWebhook(true) } : undefined}
          >
            {editWebhook ? (
              <input
                className={pgInputClass}
                type="password"
                placeholder="whsec_…"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                autoComplete="new-password"
              />
            ) : (
              <input className={pgInputClass} readOnly value="Stored on server · ••••••••" />
            )}
          </Field>
          {webhookUrl ? (
            <Field
              label="Webhook URL"
              sub="paste in Razorpay → Account & Settings → Webhooks"
              action={{
                label: 'Copy',
                onClick: () => void navigator.clipboard?.writeText(webhookUrl).then(() => onSaved('Copied')),
              }}
            >
              <input className={pgInputClass} readOnly value={webhookUrl} />
            </Field>
          ) : null}
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !keyId} onClick={() => void save()} className={pgBtnPriClass}>
          Save Razorpay keys
        </button>
        <button type="button" disabled={busy} onClick={() => void verify()} className={pgBtnClass}>
          Verify with Razorpay
        </button>
      </div>
    </div>
  );
}

function CompanyRow({
  company,
  onSaved,
}: {
  company: RazorpayCompanyKey;
  onSaved: (msg: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{company.name}</p>
          <p className="text-xs text-slate-500">
            {company.hasOwnKeys ? 'Own Razorpay keys' : 'Uses factory keys'}
          </p>
        </div>
        <button
          type="button"
          className="text-sm font-semibold text-emerald-700 dark:text-emerald-400"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Close' : company.hasOwnKeys ? 'Edit keys' : 'Add keys'}
        </button>
      </div>
      {open ? (
        <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <RazorpayKeyFields
            initialKeyId={company.keyId}
            secretStored={company.hasOwnKeys}
            companyId={company.id}
            onSaved={onSaved}
          />
        </div>
      ) : null}
    </li>
  );
}

export function RazorpayKeysCard({
  razorpay,
  onPatchOneAccount,
  onFlash,
}: {
  razorpay: RazorpayPgState;
  onPatchOneAccount: (v: boolean) => void;
  onFlash: (m: string) => void;
}) {
  const [tab, setTab] = useState<'factory' | 'company'>('factory');
  const r = razorpay;

  return (
    <Card
      title="Razorpay keys"
      hint="Razorpay Dashboard → Account & Settings → API Keys. Key secret stays on the server."
    >
      {r.source === 'env' && !r.secretStored ? (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-950">
          Using API server env keys until you save factory keys here.
        </p>
      ) : null}
      {r.configured ? (
        <p className="mb-4 text-[13px] text-emerald-800">
          Active · {r.mode === 'live' ? 'Live' : 'Test'} keys
          {r.source === 'factory' ? ' (this factory)' : r.source === 'env' ? ' (server env)' : ''}
        </p>
      ) : (
        <p className="mb-4 text-[13px] text-slate-500">
          Add factory keys so every branch can show a Razorpay QR. Child GST companies can have their own
          keys if you turn the switch off.
        </p>
      )}

      <label className="mb-4 flex gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
        <Switch
          checked={r.oneAccountForAll}
          onChange={(v) => {
            onPatchOneAccount(v);
            if (v) setTab('factory');
          }}
        />
        <span>
          <b>One Razorpay account for all branches & GST companies</b>
          <span className="block text-xs text-slate-500">
            {r.oneAccountForAll
              ? 'Factory, every branch, and every child company use these keys.'
              : 'Factory has its own keys. Each GST company below can override. Branches follow their GST company, then factory.'}
          </span>
        </span>
      </label>

      <div className="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800">
        <TabBtn on={tab === 'factory'} onClick={() => setTab('factory')} h={r.secretStored ? 'ok' : 'warn'}>
          Factory
        </TabBtn>
        {!r.oneAccountForAll ? (
          <TabBtn on={tab === 'company'} onClick={() => setTab('company')}>
            Child companies
          </TabBtn>
        ) : null}
      </div>

      {tab === 'factory' ? (
        <RazorpayKeyFields
          initialKeyId={r.keyId}
          secretStored={r.secretStored}
          webhookSecretStored={r.webhookSecretStored}
          showWebhook
          webhookUrl={r.webhookUrl}
          onSaved={onFlash}
        />
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-slate-50 dark:divide-slate-800 dark:bg-slate-800/60">
          {r.companies.length ? (
            r.companies.map((c) => <CompanyRow key={c.id} company={c} onSaved={onFlash} />)
          ) : (
            <li className="px-3 py-3 text-sm text-slate-500">No GST companies yet.</li>
          )}
        </ul>
      )}
    </Card>
  );
}
