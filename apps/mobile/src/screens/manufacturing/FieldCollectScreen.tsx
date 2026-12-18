import React, { useCallback, useMemo, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Card, Icon, Text, useTheme } from 'react-native-paper';
import { ManagerTabHeader } from '../../components/manufacturing/branch-manager-dashboard';
import { FieldPaymentModeChips } from '../../components/manufacturing/field-desk-ui';
import { EmptyState, LoadingState, PrimaryButton, Screen } from '../../components/ui';
import { manufacturingApi } from '../../lib/api';
import { useFieldDesk } from '../../lib/field-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../theme/mfg-tokens';
import type { FieldTabParamList } from '../../navigation/types';

type BillRow = {
  id: string;
  billNo: string;
  partnerId?: string | null;
  customerName?: string | null;
  balanceDue: number;
  grandTotal: number;
  workSite?: { name?: string };
  partner?: { id: string; displayName: string; currentOutstanding?: number } | null;
};

type PartnerRow = {
  id: string;
  name: string;
  mobile?: string;
  outstanding?: number;
};

const MODES = ['CASH', 'UPI', 'BANK'] as const;

type CollectRoute = RouteProp<FieldTabParamList, 'FieldCollect'>;

export function FieldCollectScreen() {
  const route = useRoute<CollectRoute>();
  const { refresh: refreshDesk } = useFieldDesk();
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<BillRow[]>([]);
  const [partnerQuery, setPartnerQuery] = useState('');
  const [partnerHits, setPartnerHits] = useState<PartnerRow[]>([]);
  const [partnerLoading, setPartnerLoading] = useState(false);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(route.params?.partnerId ?? null);
  const [partyOutstanding, setPartyOutstanding] = useState<number | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]>('CASH');
  const [ref, setRef] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.fieldMyBills(true);
      const data = unwrapData<{ bills?: BillRow[] }>(res.data);
      setBills(data.bills ?? []);
    } catch {
      setBills([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPartnerContext = useCallback(async (partnerId: string) => {
    try {
      const res = await manufacturingApi.fieldPartnerCollectContext(partnerId);
      const data = unwrapData<{
        partner?: { currentOutstanding: number; displayName: string };
        openBills?: BillRow[];
      }>(res.data);
      if (data.partner) {
        setPartyOutstanding(data.partner.currentOutstanding);
        setPartnerQuery(data.partner.displayName);
      }
      if (data.openBills?.length) {
        setBills((prev) => {
          const map = new Map(prev.map((b) => [b.id, b]));
          for (const b of data.openBills!) map.set(b.id, b as BillRow);
          return Array.from(map.values());
        });
      }
    } catch {
      /* keep list from my-bills */
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (route.params?.partnerId) {
        setSelectedPartnerId(route.params.partnerId);
        void loadPartnerContext(route.params.partnerId);
      }
    }, [load, loadPartnerContext, route.params?.partnerId]),
  );

  const searchPartners = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setPartnerHits([]);
      return;
    }
    setPartnerLoading(true);
    try {
      const res = await manufacturingApi.listCustomers(q.trim());
      const data = unwrapData<{ partners?: Array<Record<string, unknown>> }>(res.data);
      setPartnerHits(
        (data.partners ?? []).map((p) => ({
          id: String(p.id),
          name: String(p.displayName ?? 'Customer'),
          mobile: p.mobile != null ? String(p.mobile) : undefined,
          outstanding: p.currentOutstanding != null ? Number(p.currentOutstanding) : undefined,
        })),
      );
    } catch {
      setPartnerHits([]);
    } finally {
      setPartnerLoading(false);
    }
  }, []);

  const visibleBills = useMemo(() => {
    if (!selectedPartnerId) return bills;
    return bills.filter((b) => b.partnerId === selectedPartnerId);
  }, [bills, selectedPartnerId]);

  const unassignedBills = useMemo(
    () => bills.filter((b) => !b.partnerId),
    [bills],
  );

  const selected = visibleBills.find((b) => b.id === selectedId) ?? bills.find((b) => b.id === selectedId);

  const selectPartner = (p: PartnerRow) => {
    setSelectedPartnerId(p.id);
    setPartnerHits([]);
    setPartnerQuery(p.name);
    setPartyOutstanding(p.outstanding ?? null);
    setSelectedId(null);
    setAmount('');
    void loadPartnerContext(p.id);
  };

  const submit = async () => {
    if (!selected) {
      Alert.alert('Select bill', 'Pick an open bill to collect against.');
      return;
    }
    const n = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(n) || n <= 0) {
      Alert.alert('Amount', 'Enter collection amount.');
      return;
    }
    if (n > selected.balanceDue + 0.01) {
      Alert.alert('Amount', `Cannot exceed due ${formatInr(selected.balanceDue)}`);
      return;
    }
    if (mode !== 'CASH' && !proofUrl && !ref.trim()) {
      Alert.alert('Proof', 'Add UTR/reference or upload payment screenshot.');
      return;
    }
    setBusy(true);
    try {
      const res = await manufacturingApi.recordBillPayment(selected.id, {
        amount: n,
        paymentMode: mode,
        transactionRef: mode !== 'CASH' ? ref.trim() : undefined,
        documentUrl: proofUrl ?? undefined,
      });
      const data = unwrapData<{ pendingApproval?: boolean; message?: string }>(res.data);
      Alert.alert(
        data.pendingApproval ? 'Submitted' : 'Recorded',
        data.message ??
          (data.pendingApproval
            ? 'Accounts will approve. Cash needs owner sign-off after accounts.'
            : 'Payment recorded.'),
      );
      setAmount('');
      setRef('');
      setProofUrl(null);
      setProofName(null);
      setSelectedId(null);
      await load();
      if (selectedPartnerId) await loadPartnerContext(selectedPartnerId);
      await refreshDesk();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not record payment');
    } finally {
      setBusy(false);
    }
  };

  const pickProof = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos', 'Allow photo access to attach payment proof.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setUploadingProof(true);
    try {
      const name = asset.fileName ?? `proof-${Date.now()}.jpg`;
      const up = await manufacturingApi.uploadPaymentProof({
        uri: asset.uri,
        name,
        type: asset.mimeType ?? 'image/jpeg',
      });
      const data = unwrapData<{ url?: string; fileName?: string }>(up.data);
      setProofUrl(data.url ?? null);
      setProofName(data.fileName ?? name);
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : 'Could not upload');
    } finally {
      setUploadingProof(false);
    }
  };

  if (loading) return <LoadingState message="Loading dues…" />;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <ManagerTabHeader title="Collect" subtitle="Party ledger · cash / UPI / bank" />

      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Text variant="labelLarge" style={{ fontWeight: '800' }}>Find customer</Text>
        <TextInput
          value={partnerQuery}
          onChangeText={(v) => {
            setPartnerQuery(v);
            void searchPartners(v);
          }}
          placeholder="Search shop / party name"
          placeholderTextColor={TRADE_DESK.muted}
          style={{
            borderWidth: 1,
            borderColor: TRADE_DESK.border,
            borderRadius: 12,
            padding: 12,
            color: TRADE_DESK.text,
            backgroundColor: TRADE_DESK.card,
          }}
        />
        {partnerLoading ? <Text variant="bodySmall">Searching…</Text> : null}
        {partnerHits.map((p) => (
          <Card key={p.id} mode="outlined" onPress={() => selectPartner(p)}>
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '800' }}>{p.name}</Text>
              {p.mobile ? <Text variant="bodySmall">{p.mobile}</Text> : null}
              {p.outstanding != null && p.outstanding > 0 ? (
                <Text variant="labelMedium" style={{ marginTop: 4, color: TRADE_DESK.earth }}>
                  Ledger outstanding {formatInr(p.outstanding)}
                </Text>
              ) : null}
            </Card.Content>
          </Card>
        ))}

        {selectedPartnerId && partyOutstanding != null ? (
          <Card style={{ backgroundColor: theme.colors.primaryContainer }}>
            <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon source="book-open-outline" size={28} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Text variant="labelMedium" style={{ fontWeight: '700' }}>Party ledger (company)</Text>
                <Text variant="titleMedium" style={{ fontWeight: '800' }}>
                  {formatInr(partyOutstanding)} outstanding
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
                  Your open bills below — collect mode-wise like web
                </Text>
              </View>
            </Card.Content>
          </Card>
        ) : null}

        {selectedPartnerId ? (
          <PrimaryButton
            label="Show all open bills"
            onPress={() => {
              setSelectedPartnerId(null);
              setPartyOutstanding(null);
            }}
          />
        ) : null}

        <Text variant="labelLarge" style={{ fontWeight: '800', marginTop: spacing.sm }}>
          {selectedPartnerId ? 'Open bills (this party)' : 'All your open bills'}
        </Text>

        {visibleBills.length === 0 ? (
          <EmptyState message="No open bills for this filter." />
        ) : (
          visibleBills.map((b) => (
            <Card
              key={b.id}
              mode={selectedId === b.id ? 'elevated' : 'outlined'}
              onPress={() => {
                setSelectedId(b.id);
                setAmount(String(b.balanceDue));
              }}
              style={selectedId === b.id ? { borderColor: theme.colors.primary, borderWidth: 2 } : undefined}
            >
              <Card.Content>
                <Text variant="titleSmall" style={{ fontWeight: '800' }}>{b.billNo}</Text>
                <Text variant="bodyMedium">
                  {b.partner?.displayName ?? b.customerName ?? 'Customer'}
                </Text>
                {b.workSite?.name ? (
                  <Text variant="bodySmall" style={{ color: TRADE_DESK.muted }}>{b.workSite.name}</Text>
                ) : null}
                <Text variant="titleMedium" style={{ marginTop: 6, fontWeight: '800', color: TRADE_DESK.primary }}>
                  Due {formatInr(b.balanceDue)}
                </Text>
              </Card.Content>
            </Card>
          ))
        )}

        {!selectedPartnerId && unassignedBills.length > 0 ? (
          <Text variant="bodySmall" style={{ color: TRADE_DESK.muted }}>
            {unassignedBills.length} bill(s) without linked party — select bill directly above.
          </Text>
        ) : null}

        {selected ? (
          <>
            <Text variant="labelLarge" style={{ fontWeight: '800' }}>Payment mode</Text>
            <FieldPaymentModeChips
              modes={MODES}
              value={mode}
              onChange={(m) => {
                if (m === 'CASH' || m === 'UPI' || m === 'BANK') setMode(m);
              }}
            />
            <Text variant="labelMedium" style={{ fontWeight: '700', color: TRADE_DESK.muted }}>Amount (₹)</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              style={{
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                borderRadius: 10,
                padding: 12,
                fontSize: 18,
                color: TRADE_DESK.text,
                backgroundColor: TRADE_DESK.card,
              }}
            />
            {mode !== 'CASH' ? (
              <>
                <Text variant="labelMedium" style={{ fontWeight: '700', color: TRADE_DESK.muted }}>UTR / reference</Text>
                <TextInput
                  value={ref}
                  onChangeText={setRef}
                  placeholder="Transaction reference"
                  placeholderTextColor={TRADE_DESK.muted}
                  style={{
                    borderWidth: 1,
                    borderColor: TRADE_DESK.border,
                    borderRadius: 10,
                    padding: 12,
                    color: TRADE_DESK.text,
                    backgroundColor: TRADE_DESK.card,
                  }}
                />
                <PrimaryButton
                  label={uploadingProof ? 'Uploading…' : proofUrl ? `Proof: ${proofName ?? 'attached'}` : 'Upload payment screenshot'}
                  onPress={() => void pickProof()}
                />
              </>
            ) : null}
            <PrimaryButton label={busy ? 'Submitting…' : 'Submit collection'} onPress={() => void submit()} disabled={busy} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
