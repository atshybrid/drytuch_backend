import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCanApproveCashDeposits } from '../../lib/branch-permissions';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type Transfer = {
  id: string;
  transferNo?: string;
  amount?: number;
  retailBranch?: { name?: string; code?: string };
  toBankAccount?: { label?: string; bankName?: string };
};

export function BranchCashDepositsScreen() {
  const { user } = useAuth();
  const perms = getUserPermissions(user);
  const canApprove = mfgCanApproveCashDeposits(perms);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Transfer[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [approveId, setApproveId] = useState<string | null>(null);
  const [utr, setUtr] = useState('');
  const [slipUri, setSlipUri] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.listCashTransfers({ status: 'PENDING_APPROVAL' });
      const data = unwrapData<{ transfers?: Transfer[] }>(res.data);
      setRows(data.transfers ?? []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const pending = useMemo(() => rows, [rows]);

  const openApprove = (id: string) => {
    setApproveId(id);
    setUtr('');
    setSlipUri(null);
  };

  const pickSlip = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photos to attach bank deposit slip.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.75,
      mediaTypes: ['images'],
    });
    if (!result.canceled && result.assets[0]?.uri) setSlipUri(result.assets[0].uri);
  };

  const approve = async () => {
    if (!approveId) return;
    const utrTrim = utr.replace(/\s/g, '');
    if (utrTrim.length < 6) {
      Alert.alert('UTR required', 'Enter the bank UTR / reference number from the deposit.');
      return;
    }
    setBusyId(approveId);
    try {
      let bankSlipUrl: string | undefined;
      if (slipUri) {
        const up = await manufacturingApi.uploadExpenseReceipt({
          uri: slipUri,
          name: `deposit-slip-${approveId.slice(0, 8)}.jpg`,
          type: 'image/jpeg',
        });
        const doc = unwrapData<{ url?: string }>(up.data);
        bankSlipUrl = doc.url;
      }
      await manufacturingApi.approveCashTransfer(approveId, { utrNumber: utrTrim, bankSlipUrl });
      setApproveId(null);
      await load();
    } catch (e: unknown) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not approve');
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (id: string) => {
    setBusyId(id);
    try {
      await manufacturingApi.rejectCashTransfer(id, 'Rejected on mobile');
      await load();
    } catch (e: unknown) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not reject');
    } finally {
      setBusyId(null);
    }
  };

  if (!canApprove) {
    return (
      <View style={{ flex: 1, padding: spacing.lg, backgroundColor: TRADE_DESK.bg }}>
        <Text style={{ color: TRADE_DESK.muted }}>Accounts / owner permission required to approve deposits.</Text>
      </View>
    );
  }

  if (loading && !pending.length) return <LoadingState />;

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
      >
        <Text style={{ fontSize: 13, color: TRADE_DESK.muted, marginBottom: spacing.md }}>
          Approve branch cash moved to company bank. Enter UTR and attach deposit slip when approving.
        </Text>
        {pending.length === 0 ? (
          <EmptyState message="No pending deposits. Branches submit from Cash ledger → deposit to bank." />
        ) : (
          pending.map((t) => (
            <View
              key={t.id}
              style={{
                marginBottom: spacing.md,
                padding: spacing.md,
                borderRadius: 14,
                backgroundColor: TRADE_DESK.card,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
              }}
            >
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{t.transferNo ?? t.id.slice(0, 8)}</Text>
              <Text style={{ color: TRADE_DESK.muted, marginTop: 4 }}>
                {t.retailBranch?.name ?? 'Branch'} → {t.toBankAccount?.label ?? t.toBankAccount?.bankName ?? 'Bank'}
              </Text>
              <Text style={{ fontSize: 22, fontWeight: '800', marginTop: 8, color: TRADE_DESK.forest }}>
                {formatInr(Number(t.amount ?? 0))}
              </Text>
              <View style={{ flexDirection: 'row', gap: 16, marginTop: spacing.sm }}>
                <Text
                  onPress={() => openApprove(t.id)}
                  style={{ fontWeight: '700', color: TRADE_DESK.forest, opacity: busyId === t.id ? 0.5 : 1 }}
                >
                  Approve
                </Text>
                <Text
                  onPress={() => void reject(t.id)}
                  style={{ fontWeight: '700', color: '#B91C1C', opacity: busyId === t.id ? 0.5 : 1 }}
                >
                  Reject
                </Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(approveId)} animationType="slide" transparent onRequestClose={() => setApproveId(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }} onPress={() => setApproveId(null)}>
          <Pressable style={{ backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: spacing.lg }} onPress={(e) => e.stopPropagation()}>
            <Text style={{ fontSize: 18, fontWeight: '800', marginBottom: spacing.sm }}>Approve deposit</Text>
            <Text style={{ color: TRADE_DESK.muted, marginBottom: spacing.md }}>Bank UTR / reference (required)</Text>
            <TextInput
              value={utr}
              onChangeText={setUtr}
              placeholder="e.g. 123456789012"
              autoCapitalize="characters"
              style={{
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                borderRadius: 12,
                padding: 12,
                marginBottom: spacing.md,
              }}
            />
            <Pressable onPress={() => void pickSlip()} style={{ marginBottom: spacing.lg }}>
              <Text style={{ fontWeight: '700', color: TRADE_DESK.forest }}>
                {slipUri ? 'Slip attached — tap to change' : 'Attach deposit slip (photo)'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void approve()}
              style={{ backgroundColor: TRADE_DESK.forest, borderRadius: 12, padding: 14, alignItems: 'center' }}
            >
              <Text style={{ color: '#fff', fontWeight: '800' }}>Confirm approval</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
