import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';

export type MfgUpiPayConfig = {
  vpa: string | null;
  payeeName: string;
};

type TreasuryBankRow = {
  id: string;
  label?: string;
  accountHolder?: string | null;
  upiId?: string | null;
  isDefault?: boolean;
};

const cacheByKey = new Map<string, MfgUpiPayConfig>();

function cacheKey(retailBranchId?: string) {
  return retailBranchId?.trim() || '__tenant__';
}

function parseSettings(settings: Record<string, unknown> | undefined, branchName?: string): MfgUpiPayConfig {
  const vpaRaw = settings?.bankUpi;
  const vpa = typeof vpaRaw === 'string' && vpaRaw.trim() ? vpaRaw.trim() : null;
  const businessName = typeof settings?.businessName === 'string' ? settings.businessName.trim() : '';
  const legalName = typeof settings?.legalName === 'string' ? settings.legalName.trim() : '';
  const holder =
    typeof settings?.bankAccountHolder === 'string' ? settings.bankAccountHolder.trim() : '';
  const payeeName = holder || legalName || businessName || branchName?.trim() || 'Merchant';
  return { vpa, payeeName };
}

async function resolveBranchTreasuryUpi(
  retailBranchId: string,
  fallback: MfgUpiPayConfig,
): Promise<MfgUpiPayConfig> {
  let preferredBankId: string | undefined;
  try {
    const brRes = await manufacturingApi.getRetailBranch(retailBranchId);
    const brData = unwrapData<{ branch?: Record<string, unknown> }>(brRes.data);
    const profile = brData.branch?.branchProfile as Record<string, unknown> | undefined;
    const raw = profile?.defaultTreasuryBankAccountId;
    if (typeof raw === 'string' && raw.trim()) preferredBankId = raw.trim();
  } catch {
    /* branch profile optional */
  }

  try {
    const accRes = await manufacturingApi.listTreasuryBankAccountsForBranch(retailBranchId);
    const accData = unwrapData<{ accounts?: TreasuryBankRow[] }>(accRes.data);
    const accounts = accData.accounts ?? [];
    let pick: TreasuryBankRow | undefined;
    if (preferredBankId) pick = accounts.find((a) => a.id === preferredBankId);
    if (!pick) pick = accounts.find((a) => a.isDefault);
    if (!pick) pick = accounts.find((a) => typeof a.upiId === 'string' && a.upiId.trim());
    if (!pick) pick = accounts[0];

    const branchVpa =
      typeof pick?.upiId === 'string' && pick.upiId.trim() ? pick.upiId.trim() : null;
    if (!branchVpa) return fallback;

    const holder =
      (typeof pick.accountHolder === 'string' && pick.accountHolder.trim()) ||
      (typeof pick.label === 'string' && pick.label.trim()) ||
      '';
    return {
      vpa: branchVpa,
      payeeName: holder || fallback.payeeName,
    };
  } catch {
    return fallback;
  }
}

export function invalidateMfgUpiPayConfigCache(retailBranchId?: string) {
  if (retailBranchId) cacheByKey.delete(cacheKey(retailBranchId));
  else cacheByKey.clear();
}

export function useMfgUpiPayConfig(opts?: { retailBranchId?: string; branchName?: string }) {
  const retailBranchId = opts?.retailBranchId?.trim();
  const branchName = opts?.branchName;
  const key = cacheKey(retailBranchId);
  const [config, setConfig] = useState<MfgUpiPayConfig>(
    () => cacheByKey.get(key) ?? { vpa: null, payeeName: branchName?.trim() || 'Merchant' },
  );
  const [loading, setLoading] = useState(!cacheByKey.has(key));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.settings();
      const data = unwrapData<{ settings?: Record<string, unknown> }>(res.data);
      let next = parseSettings(data.settings, branchName);
      if (retailBranchId) {
        next = await resolveBranchTreasuryUpi(retailBranchId, next);
      }
      cacheByKey.set(key, next);
      setConfig(next);
    } catch {
      if (!cacheByKey.has(key)) {
        setConfig({ vpa: null, payeeName: branchName?.trim() || 'Merchant' });
      }
    } finally {
      setLoading(false);
    }
  }, [branchName, retailBranchId, key]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    invalidateMfgUpiPayConfigCache(retailBranchId);
    await load();
  }, [load, retailBranchId]);

  return { upiConfig: config, loading, refresh };
}
