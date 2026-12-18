import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Icon, Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { formatInr } from '../../lib/format';
import { formatPassDateShort } from '../../lib/pass-card-format';
import { CafeStackParamList } from '../../navigation/types';
import { PlanSelector } from '../../components/cafe/passes/PlanSelector';
import { PassPrimaryButton } from '../../components/cafe/passes/PassesUi';
import { parsePassPlan, type CafePassPlanRow } from '../../lib/cafe-pass-types';

type Route = RouteProp<CafeStackParamList, 'CafePassSale'>;

function istToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function addDays(from: string, days: number) {
  const d = new Date(`${from}T00:00:00+05:30`);
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

type PayMethod = 'CASH' | 'UPI' | 'CARD' | 'OTHER';

export function CafePassSaleScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [plans, setPlans] = useState<CafePassPlanRow[]>([]);
  const [planId, setPlanId] = useState('');
  const [name, setName] = useState(params?.presetName ?? '');
  const [mobile, setMobile] = useState(params?.presetMobile ?? '');
  const [startDate, setStartDate] = useState(istToday());
  const [payMethod, setPayMethod] = useState<PayMethod>('CASH');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingCustomer, setExistingCustomer] = useState<{ name: string; mobile: string } | null>(null);

  const loadPlans = useCallback(async () => {
    const res = await cafeApi.passPlans();
    const data = unwrapData<{ plans?: Array<Record<string, unknown>> }>(res.data);
    const list = (data.plans ?? []).map(parsePassPlan);
    setPlans(list);
    if (list[0] && !planId) setPlanId(list[0].id);
  }, [planId]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const selectedPlan = plans.find((p) => p.id === planId);
  const durationDays = 30;
  const endDate = addDays(startDate, durationDays - 1);

  const summary = useMemo(() => {
    if (!selectedPlan) return null;
    return {
      plan: selectedPlan.name,
      duration: `${durationDays} days`,
      rules: selectedPlan.rulesSummary[0] ?? 'Per plan',
      price: selectedPlan.priceMonthly,
      start: formatPassDateShort(startDate),
      end: formatPassDateShort(endDate),
    };
  }, [selectedPlan, startDate, endDate]);

  async function searchCustomer() {
    const m = mobile.replace(/\D/g, '').slice(0, 10);
    if (m.length !== 10) return;
    try {
      const res = await cafeApi.lookupPass({ mobile: m });
      const data = unwrapData<{ found: boolean; customer?: { name: string; mobile: string } }>(res.data);
      if (data.customer) {
        setExistingCustomer({ name: data.customer.name, mobile: data.customer.mobile });
        if (!name.trim()) setName(data.customer.name);
      } else {
        const custRes = await cafeApi.customers();
        const custData = unwrapData<{ customers?: Array<{ name: string; mobile: string }> }>(custRes.data);
        const hit = (custData.customers ?? []).find((c) => String(c.mobile).includes(m));
        if (hit) {
          setExistingCustomer({ name: hit.name, mobile: hit.mobile });
          if (!name.trim()) setName(hit.name);
        } else setExistingCustomer(null);
      }
    } catch {
      setExistingCustomer(null);
    }
  }

  async function submit() {
    const m = mobile.replace(/\D/g, '').slice(0, 10);
    if (!name.trim() || m.length !== 10 || !planId) {
      setError('Enter customer name, 10-digit mobile, and select a plan');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payNote = notes.trim() ? notes.trim() : `Payment: ${payMethod}`;
      const res = await cafeApi.assignPass({
        planId,
        customerName: name.trim(),
        mobile: m,
        validFrom: startDate,
        validTo: endDate,
        companyName: payNote.length > 0 ? undefined : undefined,
      });
      const data = unwrapData<{ pass?: { id: string } }>(res.data);
      const passId = data.pass?.id;
      if (!passId) {
        setError('Pass was not created');
        return;
      }
      navigation.replace('CafePassCreated', {
        passId,
        customerName: name.trim(),
        planName: selectedPlan?.name ?? 'Pass',
        price: selectedPlan?.priceMonthly ?? 0,
      });
    } catch {
      setError('Could not create pass. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const payOptions: { key: PayMethod; label: string }[] = [
    { key: 'CASH', label: 'Cash' },
    { key: 'UPI', label: 'UPI' },
    { key: 'CARD', label: 'Card' },
    { key: 'OTHER', label: 'Other' },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={{ padding: 4, marginRight: 8 }}>
          <Icon source="close" size={22} />
        </Pressable>
        <Text style={{ fontSize: 18, fontWeight: '800' }}>Sell monthly pass</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100 }}>
        <Section title="Customer">
          <TextInput label="Customer name *" value={name} onChangeText={setName} mode="outlined" style={{ marginBottom: 10 }} />
          <TextInput
            label="Mobile number *"
            value={mobile}
            onChangeText={(t) => setMobile(t.replace(/\D/g, '').slice(0, 10))}
            keyboardType="phone-pad"
            mode="outlined"
            style={{ marginBottom: 10 }}
          />
          <Pressable
            onPress={() => void searchCustomer()}
            style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.outline }}
          >
            <Text style={{ fontWeight: '700', fontSize: 13 }}>Search existing customer</Text>
          </Pressable>
          {existingCustomer ? (
            <View style={{ marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: theme.colors.surfaceVariant }}>
              <Text style={{ fontWeight: '800' }}>{existingCustomer.name}</Text>
              <Text style={{ fontSize: 13, marginTop: 2 }}>{existingCustomer.mobile}</Text>
              <Text style={{ fontSize: 11, marginTop: 4, opacity: 0.6 }}>Existing customer</Text>
            </View>
          ) : null}
        </Section>

        <Section title="Select plan *">
          {plans.length === 0 ? (
            <Text style={{ color: theme.colors.onSurfaceVariant }}>No active plans. Ask owner to add pass plans.</Text>
          ) : (
            <PlanSelector plans={plans} selectedId={planId} onSelect={setPlanId} />
          )}
        </Section>

        {summary ? (
          <Section title="Pass summary">
            <SummaryLine label="Plan" value={summary.plan} />
            <SummaryLine label="Duration" value={summary.duration} />
            <SummaryLine label="Includes" value={summary.rules} />
            <SummaryLine label="Price" value={formatInr(summary.price)} />
            <SummaryLine label="Start" value={summary.start} />
            <SummaryLine label="End" value={summary.end} />
          </Section>
        ) : null}

        <Section title="Payment (counter reference)">
          <Text style={{ fontSize: 11, marginBottom: 8, color: theme.colors.onSurfaceVariant }}>
            Not stored on server — note payment in your register. Optional notes below.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {payOptions.map((p) => {
              const selected = payMethod === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => setPayMethod(p.key)}
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 14,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: selected ? '#9a3412' : theme.colors.outline,
                    backgroundColor: selected ? '#fff7ed' : theme.colors.surface,
                  }}
                >
                  <Text style={{ fontWeight: '700', fontSize: 13 }}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title="Notes">
          <TextInput
            label="Optional notes"
            value={notes}
            onChangeText={setNotes}
            mode="outlined"
            multiline
            placeholder={`${payMethod} — receipt ref`}
          />
        </Section>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 12, backgroundColor: theme.colors.background, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant }}>
        <PassPrimaryButton
          label={busy ? 'Creating pass…' : 'Create pass & generate QR'}
          onPress={() => void submit()}
          loading={busy}
          disabled={busy || !planId}
        />
      </View>
      <Snackbar visible={!!error} onDismiss={() => setError(null)}>{error}</Snackbar>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={{ fontSize: 13, fontWeight: '800', marginBottom: 10, opacity: 0.55, letterSpacing: 0.3 }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ color: theme.colors.onSurfaceVariant }}>{label}</Text>
      <Text style={{ fontWeight: '700' }}>{value}</Text>
    </View>
  );
}
