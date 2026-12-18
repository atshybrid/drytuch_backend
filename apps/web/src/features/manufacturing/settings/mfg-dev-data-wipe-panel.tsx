'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { clearManufacturingToken } from '@/lib/api/manufacturing';
import { MfgBtn, MfgCard, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';

const CONFIRM_PHRASE = 'WIPE ALL MFG DATA';

export function MfgDevDataWipePanel() {
  const showUi = process.env.NEXT_PUBLIC_MFG_DEV_WIPE_UI === 'true';
  const statusQ = useQuery({
    queryKey: ['mfg-dev-wipe-status'],
    queryFn: () => manufacturingApi.devDataWipeStatus(),
    enabled: showUi,
  });

  const [password, setPassword] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');

  const wipe = useMutation({
    mutationFn: () =>
      manufacturingApi.wipeManufacturingDevData({
        password,
        confirmPhrase,
      }),
    onSuccess: (res) => {
      toast.success(res.message ?? 'Data cleared');
      clearManufacturingToken();
      window.location.href = '/manufacturing/login';
    },
    onError: (e: Error) => toast.error(e.message || 'Wipe failed'),
  });

  if (!showUi || !statusQ.data?.enabled) return null;

  return (
    <MfgCard padding="sm" className="mt-8 border-2 border-amber-300 bg-amber-50/80">
      <p className="text-sm font-bold text-amber-950">Development / staging only</p>
      <p className="mt-1 text-xs text-amber-900/90 leading-relaxed">
        Clears all manufacturing operational data for this company (branches, sales, stock, HRM, products,
        partners, etc.). Keeps the owner login mobile configured on the server. All other staff logins on this
        tenant are removed. Take a backup first.
      </p>

      <div className="mt-4 space-y-3">
        <MfgField label="Wipe password">
          <MfgInput
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
          />
        </MfgField>
        <MfgField label={`Type exactly: ${CONFIRM_PHRASE}`}>
          <MfgInput value={confirmPhrase} onChange={(e) => setConfirmPhrase(e.target.value)} autoComplete="off" />
        </MfgField>
        <MfgBtn
          variant="danger"
          disabled={wipe.isPending || !password || confirmPhrase !== CONFIRM_PHRASE}
          onClick={() => {
            if (
              !window.confirm(
                'This cannot be undone without a database backup. Clear all manufacturing data now?',
              )
            ) {
              return;
            }
            wipe.mutate();
          }}
        >
          {wipe.isPending ? 'Clearing…' : 'Clear all manufacturing data'}
        </MfgBtn>
      </div>
    </MfgCard>
  );
}
