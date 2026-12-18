import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';
import { useAuth } from './auth-context';
import { sessionFingerprint } from './session-fingerprint';

export type BranchDeskRole = 'MANAGER' | 'SALES' | string;

export type BranchDeskContext = {
  isDeputation: boolean;
  homeRetailBranchId?: string;
};

export type BranchSummary = {
  id: string;
  name: string;
  code: string;
  legalEntityId?: string | null;
  warehouseId?: string;
  branchType?: string;
  city?: string;
  state?: string;
  /** From retail branch staff assignment — drives biller vs manager desk UI */
  deskRole?: BranchDeskRole | null;
  deskContext?: BranchDeskContext;
};

type BranchState = {
  branches: BranchSummary[];
  branch: BranchSummary | null;
  loading: boolean;
  switching: boolean;
  selectBranch: (id: string) => Promise<void>;
  refreshBranches: () => Promise<void>;
};

const KEY = 'gumasta_selected_branch_id';
const BranchContext = createContext<BranchState | null>(null);

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const permissionKey = useMemo(() => sessionFingerprint(user), [user]);
  const [branches, setBranches] = useState<BranchSummary[]>([]);
  const [branch, setBranch] = useState<BranchSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);

  const mapBranch = (b: Record<string, unknown>): BranchSummary => {
    const wh = b.warehouse as Record<string, unknown> | undefined;
    const identity = b.identityBranch as Record<string, unknown> | undefined;
    const deskRaw = b.deskContext as Record<string, unknown> | undefined;
    return {
      id: String(b.id),
      name: String(b.name ?? b.displayName ?? 'Branch'),
      code: String(b.code ?? ''),
      legalEntityId: b.legalEntityId != null ? String(b.legalEntityId) : null,
      warehouseId: b.warehouseId
        ? String(b.warehouseId)
        : wh?.id
          ? String(wh.id)
          : undefined,
      branchType: b.branchType ? String(b.branchType) : undefined,
      city: b.city ? String(b.city) : identity?.city ? String(identity.city) : undefined,
      state: b.state ? String(b.state) : identity?.state ? String(identity.state) : undefined,
      deskRole: b.myStaffRole ? String(b.myStaffRole) : null,
      deskContext: deskRaw
        ? {
            isDeputation: Boolean(deskRaw.isDeputation),
            homeRetailBranchId:
              deskRaw.homeRetailBranchId != null ? String(deskRaw.homeRetailBranchId) : undefined,
          }
        : undefined,
    };
  };

  const refreshBranches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.myRetailBranches();
      const data = unwrapData<{ branches?: Array<Record<string, unknown>> }>(res.data);
      const list = (data.branches ?? []).map(mapBranch);
      setBranches(list);
      const savedId = await SecureStore.getItemAsync(KEY);
      const pick = list.find((b) => b.id === savedId) ?? list[0] ?? null;
      setBranch(pick);
      if (pick) {
        await SecureStore.setItemAsync(KEY, pick.id);
      } else if (savedId) {
        await SecureStore.deleteItemAsync(KEY);
      }
    } catch {
      setBranches([]);
      setBranch(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBranches();
  }, [refreshBranches, permissionKey]);

  const selectBranch = useCallback(
    async (id: string) => {
      const found = branches.find((b) => b.id === id);
      if (!found || found.id === branch?.id) return;
      setSwitching(true);
      try {
        setBranch(found);
        await SecureStore.setItemAsync(KEY, id);
      } finally {
        setSwitching(false);
      }
    },
    [branches, branch?.id],
  );

  const value = useMemo(
    () => ({ branches, branch, loading, switching, selectBranch, refreshBranches }),
    [branches, branch, loading, switching, selectBranch, refreshBranches],
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used within BranchProvider');
  return ctx;
}

/** Field / auditor desks — HRM self punch without a selected retail branch */
export function useBranchOptional() {
  return useContext(BranchContext);
}
