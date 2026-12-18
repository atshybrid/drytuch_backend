import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { DepotDeskHero } from '../../components/manufacturing/depot-desk-ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type GatePassRow = {
  id: string;
  passNo: string;
  status: string;
  itemsSummary?: string | null;
  vehicleNo?: string | null;
};

export function DepotChildGateScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [token, setToken] = useState('');
  const [passes, setPasses] = useState<GatePassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await manufacturingApi.tradeDepotDeskGatePasses();
      const data = unwrapData<{ passes?: GatePassRow[] }>(res.data);
      setPasses(data.passes ?? []);
    } catch {
      setPasses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const scan = async () => {
    const qr = token.trim();
    if (!qr) {
      Alert.alert('Paste QR', 'Paste the gate pass QR text from the delivery challan / printout.');
      return;
    }
    setBusy(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskScanGate({ qrToken: qr });
      const data = unwrapData<{ passNo?: string; status?: string; id?: string; alreadyApproved?: boolean }>(
        res.data,
      );
      setToken('');
      await load();
      Alert.alert(
        data.alreadyApproved ? 'Already approved' : 'Gate pass loaded',
        data.passNo ? `${data.passNo} · ${data.status ?? ''}` : 'Scan OK',
      );
    } catch (e) {
      Alert.alert('Scan failed', e instanceof Error ? e.message : 'Invalid gate QR');
    } finally {
      setBusy(false);
    }
  };

  const approve = async (passId: string, passNo: string) => {
    setBusy(true);
    try {
      await manufacturingApi.tradeDepotDeskApproveGatePass(passId, {});
      await load();
      Alert.alert('Approved', `${passNo} — stock can move to depot / in transit.`);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not approve');
    } finally {
      setBusy(false);
    }
  };

  const pending = passes.filter((p) => p.status === 'PENDING');

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <DepotDeskHero
        eyebrow="Child depot"
        title="Gate pass · QR approve"
        subtitle="Scan factory delivery QR, then approve so stock moves from pending to in transit."
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      <View style={styles.scanBox}>
        <Text style={styles.label}>Gate QR text</Text>
        <TextInput
          value={token}
          onChangeText={setToken}
          placeholder="Paste from scanned gate pass QR"
          placeholderTextColor={TRADE_DESK.meta}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={[styles.primary, busy && styles.disabled]} disabled={busy} onPress={() => void scan()}>
          <Text style={styles.primaryText}>{busy ? 'Working…' : 'Scan QR'}</Text>
        </Pressable>
      </View>
      <FlatList
        data={pending.length ? pending : passes.slice(0, 20)}
        keyExtractor={(p) => p.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} />
        }
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <Text style={styles.listTitle}>
            {pending.length ? `Awaiting approval (${pending.length})` : loading ? 'Loading…' : 'Recent gate passes'}
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.passNo}>{item.passNo}</Text>
            <Text style={styles.meta}>{item.itemsSummary ?? item.status}</Text>
            {item.vehicleNo ? <Text style={styles.meta}>Vehicle {item.vehicleNo}</Text> : null}
            {item.status === 'PENDING' ? (
              <Pressable
                style={styles.approve}
                disabled={busy}
                onPress={() => void approve(item.id, item.passNo)}
              >
                <Text style={styles.approveText}>Approve gate pass</Text>
              </Pressable>
            ) : (
              <Text style={styles.done}>{item.status.replace(/_/g, ' ')}</Text>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scanBox: { marginHorizontal: spacing.lg, marginTop: 8, padding: spacing.md, borderRadius: 16, backgroundColor: '#fff' },
  label: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: TRADE_DESK.text,
    minHeight: 44,
  },
  primary: {
    marginTop: 10,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.6 },
  listTitle: { fontWeight: '700', fontSize: 15, marginBottom: 10, color: TRADE_DESK.text },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  passNo: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  meta: { marginTop: 4, fontSize: 13, color: TRADE_DESK.muted },
  approve: {
    marginTop: 10,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  approveText: { color: '#fff', fontWeight: '700' },
  done: { marginTop: 8, fontSize: 13, fontWeight: '600', color: TRADE_DESK.forest },
});
