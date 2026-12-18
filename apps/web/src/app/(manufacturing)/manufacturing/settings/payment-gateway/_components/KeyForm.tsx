'use client';

import { useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { putPgKeys, verifyPgKeys } from '../_lib/api';
import type { Env, PgSettings } from '../_lib/types';
import { Field, pgBtnClass, pgBtnPriClass, pgInputClass } from './ui';

export function KeyForm({
  env,
  settings,
  webhook,
  sameAsProd,
  onSaved,
  onIdChange,
}: {
  env: Env;
  settings: PgSettings;
  webhook?: boolean;
  sameAsProd?: boolean;
  onSaved: (m: string) => void;
  onIdChange?: (id: string) => void;
}) {
  const keys = settings[env];
  const [clientId, setClientId] = useState(keys.clientId);
  const [secret, setSecret] = useState('');
  const [editSecret, setEditSecret] = useState(!keys.secretStored);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await putPgKeys(env, {
        clientId,
        ...(secret.trim() ? { clientSecret: secret.trim() } : {}),
      });
      setSecret('');
      setEditSecret(false);
      onSaved(env === 'production' ? 'Production keys saved' : 'Sandbox keys saved');
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      const r = await verifyPgKeys(env);
      onSaved(r.ok ? 'Cashfree accepted these keys' : `Cashfree rejected: ${r.message ?? 'authentication failed'}`);
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : 'Verify failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3.5">
      <Field
        label={env === 'production' ? 'Client ID' : 'Test client ID'}
        error={sameAsProd}
        tag={env === 'production' ? 'Live' : 'Test'}
      >
        <input
          className={pgInputClass}
          value={clientId}
          onChange={(e) => {
            setClientId(e.target.value);
            onIdChange?.(e.target.value);
          }}
          autoComplete="off"
        />
      </Field>
      {sameAsProd ? (
        <p className="-mt-2 text-xs text-red-700 dark:text-red-400">
          ✕ This matches your production ID. Cashfree test keys usually start with <b>TEST</b>. Generate
          them from the Test mode toggle in the dashboard.
        </p>
      ) : null}

      <Field
        label={env === 'production' ? 'Client secret' : 'Test client secret'}
        action={!editSecret ? { label: 'Replace', onClick: () => setEditSecret(true) } : undefined}
      >
        {editSecret ? (
          <input
            className={pgInputClass}
            type="password"
            autoFocus
            placeholder={env === 'production' ? 'cfsk_ma_prod_…' : 'cfsk_ma_test_…'}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
        ) : (
          <input className={pgInputClass} readOnly value="Stored on server · ••••••••" />
        )}
      </Field>

      {webhook ? (
        <Field
          label="Webhook URL"
          sub="paste in Cashfree → Developers → Webhooks"
          action={{
            label: 'Copy',
            onClick: () =>
              void navigator.clipboard?.writeText(settings.webhookUrl).then(() => onSaved('Copied')),
          }}
        >
          <input className={pgInputClass} readOnly value={settings.webhookUrl} />
        </Field>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void save()} className={pgBtnPriClass}>
          {env === 'production' ? 'Save keys' : 'Save test keys'}
        </button>
        <button type="button" disabled={busy} onClick={() => void verify()} className={pgBtnClass}>
          Verify with Cashfree
        </button>
      </div>
    </div>
  );
}
