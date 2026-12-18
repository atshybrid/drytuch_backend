import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { ApiError } from '@gumasta/mobile-api';
import { Banner, Btn, Card, FormSheet, KV, PageHeader, Row, RowGroup, Section, toast } from '../ui';
import { inr } from '../hrRules';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { getUserPermissions, mfgCan } from '../../../lib/branch-permissions';
import { HrShell, useHrStackScrollPadding } from '../HrShell';
import type { BranchStackParamList } from '../../../navigation/types';
import { outletKindLabel, type IncentiveOutletKind } from '../hr-incentive-outlet.util';
import { B } from '../theme';

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

type IncentiveConfigView = {
  schemeName: string;
  salesPercent: number;
  split: { manager: number; sales: number; assistant: number };
};

function normalizeIncentiveConfig(raw: Record<string, unknown>): IncentiveConfigView {
  const splitRaw = raw.split && typeof raw.split === 'object' ? (raw.split as Record<string, unknown>) : {};
  return {
    schemeName: String(raw.schemeName ?? 'Outlet sales incentive'),
    salesPercent: Number(raw.salesPercent ?? raw.defaultCommissionPct ?? 0),
    split: {
      manager: Number(splitRaw.manager ?? raw.managerSharePct ?? 60),
      sales: Number(splitRaw.sales ?? raw.salesSharePct ?? 30),
      assistant: Number(splitRaw.assistant ?? raw.assistantSharePct ?? 10),
    },
  };
}

function runActionLabel(status: string): string | undefined {
  if (status === 'DRAFT') return 'Tap to finalize run';
  if (status === 'FINALIZED') return 'Tap to push to payroll';
  if (status === 'PAID') return 'Paid via payroll';
  return undefined;
}

export function HrIncentiveBranchScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'HrIncentiveBranch'>>();
  const { branchId, branchName, outletKind, outletCode } = route.params;
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const canManageApi =
    mfgCan('manufacture.manage', permissions) || mfgCan('manufacture.hrm.manage', permissions);
  const [loading, setLoading] = useState(true);
  const [cfg, setCfg] = useState<IncentiveConfigView>(normalizeIncentiveConfig({}));
  const [runs, setRuns] = useState<Array<Record<string, unknown>>>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const kindLabel = outletKind
    ? outletKindLabel(outletKind as IncentiveOutletKind)
    : 'Outlet';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, runRes] = await Promise.all([
        manufacturingApi.branchIncentiveConfig(branchId),
        manufacturingApi.branchIncentiveRuns(branchId),
      ]);
      const cfgWrap = unwrapData<{ incentiveConfig?: Record<string, unknown> }>(cfgRes.data);
      setCfg(normalizeIncentiveConfig(cfgWrap?.incentiveConfig ?? {}));
      setRuns(unwrapData<{ runs?: Array<Record<string, unknown>> }>(runRes.data)?.runs ?? []);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const month = currentMonth();
  const headerSub = useMemo(() => {
    const bits = [kindLabel, outletCode].filter(Boolean);
    return bits.length ? `${bits.join(' · ')} · rules & runs` : 'Incentive rules & runs';
  }, [kindLabel, outletCode]);

  const calculateMonth = async () => {
    if (!canManageApi) {
      toast('Need HR manage permission to calculate');
      return;
    }
    setBusy(true);
    try {
      await manufacturingApi.calculateBranchIncentive(branchId, month);
      toast(`Calculated ${month}`);
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Calculate failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <PageHeader title={branchName ?? 'Outlet'} sub={headerSub} onBack={() => navigation.goBack()} />

        {!canManageApi && canEdit ? (
          <Banner
            kind="warn"
            title="View only"
            body="Your role can open outlets but needs manufacture.manage or hrm.manage to save rules or calculate."
          />
        ) : null}

        <Card>
          <KV k="Scheme" v={cfg.schemeName} />
          <KV k="% of branch sales" v={`${cfg.salesPercent}%`} />
          <KV
            k="Split (manager · sales · assistant)"
            v={`${cfg.split.manager}% · ${cfg.split.sales}% · ${cfg.split.assistant}%`}
          />
        </Card>

        {canEdit && canManageApi ? (
          <View style={{ gap: 10, marginTop: 4 }}>
            <Text style={styles.flowTitle}>Month-end flow</Text>
            <View style={styles.flowSteps}>
              <Text style={styles.flowStep}>1 · Edit rules</Text>
              <Text style={styles.flowStep}>2 · Calculate month</Text>
              <Text style={styles.flowStep}>3 · Finalize run</Text>
              <Text style={styles.flowStep}>4 · Push to payroll</Text>
            </View>
            <Btn kind="secondary" label="Edit incentive rules" onPress={() => setEditOpen(true)} />
            <Btn
              kind="primary"
              label={busy ? 'Working…' : `Calculate ${month}`}
              onPress={() => void calculateMonth()}
            />
          </View>
        ) : null}

        <Section title="Past runs" />
        {!runs.length && !loading ? (
          <KV k="Status" v={`No runs yet — calculate ${month} after rules are set.`} />
        ) : null}
        <RowGroup>
          {runs.map((r) => {
            const status = String(r.status ?? 'DRAFT');
            const id = String(r.id);
            const period = String(r.periodMonth ?? r.month ?? 'Month').slice(0, 7);
            const hint = runActionLabel(status);
            return (
              <Row
                key={id}
                title={period}
                sub={[status, hint].filter(Boolean).join(' · ')}
                right={r.netIncentive != null ? inr(Number(r.netIncentive)) : r.totalIncentive != null ? inr(Number(r.totalIncentive)) : undefined}
                chevron={Boolean(canEdit && canManageApi && hint)}
                onPress={
                  canEdit && canManageApi && status === 'DRAFT'
                    ? async () => {
                        try {
                          await manufacturingApi.finalizeBranchIncentive(id);
                          toast('Run finalized');
                          await load();
                        } catch (e) {
                          toast(e instanceof ApiError ? e.message : 'Finalize failed');
                        }
                      }
                    : canEdit && canManageApi && status === 'FINALIZED'
                      ? async () => {
                          try {
                            const res = await manufacturingApi.pushBranchIncentiveToPayroll(id);
                            const n = unwrapData<{ pushedCount?: number }>(res.data)?.pushedCount;
                            toast(n != null ? `Pushed ${n} lines to payroll` : 'Pushed to payroll');
                            await load();
                          } catch (e) {
                            toast(e instanceof ApiError ? e.message : 'Push failed');
                          }
                        }
                      : undefined
                }
              />
            );
          })}
        </RowGroup>
      </ScrollView>

      {editOpen ? (
        <FormSheet
          visible
          title="Incentive rules"
          sub="Applies to this outlet only. Split must total 100%."
          fields={[
            { key: 'schemeName', label: 'Scheme name', required: true, initial: cfg.schemeName },
            {
              key: 'salesPercent',
              label: '% of branch sales',
              type: 'number',
              initial: String(cfg.salesPercent),
            },
            { key: 'managerSharePct', label: 'Manager %', type: 'number', initial: String(cfg.split.manager) },
            { key: 'salesSharePct', label: 'Sales staff %', type: 'number', initial: String(cfg.split.sales) },
            {
              key: 'assistantSharePct',
              label: 'Assistant %',
              type: 'number',
              initial: String(cfg.split.assistant),
            },
          ]}
          cta="Save rules"
          onClose={() => setEditOpen(false)}
          onSubmit={async (v) => {
            const m = Number(v.managerSharePct);
            const s = Number(v.salesSharePct);
            const a = Number(v.assistantSharePct);
            if (m + s + a !== 100) return 'Manager + sales + assistant must total 100%';
            try {
              await manufacturingApi.updateBranchIncentiveConfig(branchId, {
                schemeName: v.schemeName.trim(),
                salesPercent: Number(v.salesPercent),
                split: { manager: m, sales: s, assistant: a },
              });
              setEditOpen(false);
              toast('Rules saved');
              await load();
            } catch (e) {
              return e instanceof ApiError ? e.message : 'Save failed';
            }
          }}
        />
      ) : null}
    </HrShell>
  );
}

const styles = {
  flowTitle: { fontSize: 13, fontWeight: '800' as const, color: B.ink, marginBottom: 4 },
  flowSteps: { gap: 4, marginBottom: 8 },
  flowStep: { fontSize: 12, color: B.muted, fontWeight: '600' as const },
};
