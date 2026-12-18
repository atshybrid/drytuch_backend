import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { LoadingState, Screen } from '../../components/ui';
import { TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { spacing } from '../../theme/design-tokens';
import type { AuditorStackParamList } from '../../navigation/types';
import { auditorAuditStatusLabel } from '../../lib/auditor-audit-status';

export function AuditorMyAuditsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<AuditorStackParamList>>();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.branchAuditorMyAudits();
      setRows((res as { audits?: Array<Record<string, unknown>> }).audits ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading) return <LoadingState message="Loading audits…" />;

  return (
    <Screen scroll>
      <View style={{ padding: spacing.lg, gap: spacing.sm }}>
        {rows.map((a) => (
          <Pressable
            key={String(a.id)}
            onPress={() =>
              nav.navigate('AuditorAuditDetail', {
                branchId: String(a.retailBranchId),
                auditId: String(a.id),
                branchName: String((a.branch as { name?: string })?.name ?? 'Branch'),
              })
            }
            style={{
              backgroundColor: TRADE_DESK.card,
              borderRadius: 12,
              padding: spacing.md,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontWeight: '600' }}>{(a.branch as { name?: string })?.name ?? 'Branch'}</Text>
            <Text style={{ color: TRADE_DESK.muted, fontSize: 12 }}>
              {String(a.auditDate)} · {auditorAuditStatusLabel(String(a.status))} · {String(a.lineCount)} lines
            </Text>
          </Pressable>
        ))}
        {!rows.length ? <Text style={{ color: TRADE_DESK.muted }}>No audits yet.</Text> : null}
      </View>
    </Screen>
  );
}
