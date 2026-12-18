import React, { useCallback, useState } from 'react';
import { FlatList, Image, View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBranch } from '../../lib/branch-context';
import { manufacturingApi } from '../../lib/api';
import { imageSourceUri } from '../../lib/media-url';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import type { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type LogRow = {
  id: string;
  eventDate: string;
  vendorName?: string | null;
  description?: string | null;
  amountInr?: number | null;
  photoUrls?: string[];
};

export function BranchOpsHistoryScreen() {
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchOpsHistory'>>();
  const { branch } = useBranch();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { catalogItemId, name } = route.params;
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!branch?.id) return;
    const res = await manufacturingApi.branchOpsLogs({
      retailBranchId: branch.id,
      catalogItemId,
      limit: 50,
    });
    const data = unwrapData<{ logs?: LogRow[] }>(res.data);
    setLogs(data.logs ?? []);
  }, [branch?.id, catalogItemId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load().finally(() => setLoading(false));
    }, [load]),
  );

  if (loading) return <LoadingState message="Loading history…" />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <FlatList
        data={logs}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: spacing.md }}>
            History · {name}
          </Text>
        }
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, padding: spacing.xl }}>No records yet.</Text>
        }
        renderItem={({ item }) => (
          <View
            style={{
              backgroundColor: TRADE_DESK.surface,
              borderRadius: 14,
              padding: spacing.md,
              marginBottom: spacing.sm,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
            }}
          >
            <Text style={{ fontWeight: '800', fontSize: 15 }}>{item.eventDate}</Text>
            {item.vendorName ? <Text style={{ marginTop: 4 }}>{item.vendorName}</Text> : null}
            {item.description ? (
              <Text style={{ marginTop: 4, color: TRADE_DESK.muted }}>{item.description}</Text>
            ) : null}
            {item.amountInr != null ? (
              <Text style={{ marginTop: 6, fontWeight: '700' }}>{formatInr(item.amountInr)}</Text>
            ) : null}
            {item.photoUrls?.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm }}>
                {item.photoUrls.map((url) => {
                  const uri = imageSourceUri(url);
                  if (!uri) return null;
                  return (
                    <Image
                      key={url}
                      source={{ uri }}
                      style={{ width: 72, height: 72, borderRadius: 8 }}
                    />
                  );
                })}
              </View>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}
