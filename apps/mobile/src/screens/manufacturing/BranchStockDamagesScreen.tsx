import React, { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { MfgIcon } from '../../components/mfg-icons';
import { EmptyState, LoadingState, Screen } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';

type DamageClaim = {
  requestId: string;
  requestNo: string;
  receivedAt: string | null;
  damageSettlement: {
    status?: string;
    totalCharge?: number;
    chargeAmount?: number;
    items?: Array<{
      productName?: string;
      variantName?: string;
      damageQty?: number;
      lineValue?: number;
    }>;
  };
};

function statusLabel(status?: string) {
  switch (status) {
    case 'PENDING':
      return { text: 'Pending HQ approval', color: '#b45309', bg: '#fef3c7' };
    case 'WAIVED':
      return { text: 'Waived — no charge', color: '#15803d', bg: '#dcfce7' };
    case 'CHARGED_BRANCH':
      return { text: 'Charged to branch', color: '#b91c1c', bg: '#fee2e2' };
    case 'CHARGED_EMPLOYEE':
      return { text: 'Charged to employee', color: '#b91c1c', bg: '#fee2e2' };
    default:
      return { text: status ?? 'Unknown', color: TRADE_DESK.muted, bg: TRADE_DESK.card };
  }
}

export function BranchStockDamagesScreen({ embedded }: { embedded?: boolean }) {
  const { branch } = useBranch();
  const [loading, setLoading] = useState(true);
  const [claims, setClaims] = useState<DamageClaim[]>([]);

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.listBranchStockDamages(branch.id);
      const data = unwrapData<{ claims?: DamageClaim[] }>(res.data);
      setClaims(data.claims ?? []);
    } catch {
      setClaims([]);
    } finally {
      setLoading(false);
    }
  }, [branch]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !claims.length) {
    return <LoadingState message="Loading damage claims…" />;
  }

  return (
    <Screen
      scroll
      style={{ ...tradeDeskScreenStyle(), paddingTop: embedded ? spacing.sm : 0, paddingBottom: 24 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: TRADE_DESK.text, marginBottom: 4 }}>
        Transit damage claims
      </Text>
      <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginBottom: spacing.md }}>
        Reported when receiving stock. HQ approves waive or charge to branch / employee.
      </Text>

      {!claims.length ? (
        <EmptyState message="No damage claims for this branch" />
      ) : (
        claims.map((c) => {
          const st = statusLabel(c.damageSettlement?.status);
          const items = c.damageSettlement?.items ?? [];
          const dmgUnits = items.reduce((s, i) => s + Number(i.damageQty ?? 0), 0);
          const est = Number(c.damageSettlement?.totalCharge ?? 0);
          return (
            <View
              key={c.requestId}
              style={{
                backgroundColor: TRADE_DESK.card,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                padding: 14,
                marginBottom: spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <MfgIcon name="warning" size={20} color="#dc2626" />
                <Text style={{ flex: 1, fontWeight: '800', color: TRADE_DESK.text }}>{c.requestNo}</Text>
                <View style={{ backgroundColor: st.bg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: st.color }}>{st.text}</Text>
                </View>
              </View>
              {c.receivedAt ? (
                <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginBottom: 8 }}>
                  Received {new Date(c.receivedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </Text>
              ) : null}
              <Text style={{ fontSize: 13, color: TRADE_DESK.text, marginBottom: 6 }}>
                {dmgUnits} damaged unit{dmgUnits === 1 ? '' : 's'}
                {est > 0 ? ` · Est. ${formatInr(est)}` : ''}
              </Text>
              {items.map((line, i) => (
                <Text key={i} style={{ fontSize: 12, color: TRADE_DESK.muted }}>
                  · {line.productName}
                  {line.variantName ? ` (${line.variantName})` : ''} — {line.damageQty ?? 0} pcs
                </Text>
              ))}
            </View>
          );
        })
      )}
    </Screen>
  );
}
