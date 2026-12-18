import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { HrmFieldLabel, HrmScreenHeader, HrmTextInput } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState, PrimaryButton, Screen } from '../../components/ui';

type InvoiceProfile = {
  invoiceName?: string;
  displayName?: string;
  gstin?: string;
  foodLicenseNo?: string;
  logoUrl?: string;
  invoiceAddress?: string;
  invoiceCity?: string;
  invoiceState?: string;
  invoicePincode?: string;
};

export function BranchInvoiceSettingsScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    invoiceName: '',
    displayName: '',
    gstin: '',
    foodLicenseNo: '',
    logoUrl: '',
    invoiceAddress: '',
    invoiceCity: '',
    invoiceState: '',
    invoicePincode: '',
  });

  useEffect(() => {
    void (async () => {
      if (!branch) return;
      setLoading(true);
      try {
        const res = await manufacturingApi.getRetailBranch(branch.id);
        const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
        const profile = (data.branch?.branchProfile ?? {}) as InvoiceProfile;
        setForm({
          invoiceName: profile.invoiceName ?? '',
          displayName: profile.displayName ?? '',
          gstin: profile.gstin ?? '',
          foodLicenseNo: profile.foodLicenseNo ?? '',
          logoUrl: profile.logoUrl ?? '',
          invoiceAddress: profile.invoiceAddress ?? '',
          invoiceCity: profile.invoiceCity ?? '',
          invoiceState: profile.invoiceState ?? '',
          invoicePincode: profile.invoicePincode ?? '',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [branch]);

  const save = async () => {
    if (!branch) return;
    setSaving(true);
    try {
      await manufacturingApi.updateRetailBranchProfile(branch.id, {
        invoiceName: form.invoiceName.trim() || undefined,
        displayName: form.displayName.trim() || undefined,
        gstin: form.gstin.trim().toUpperCase() || undefined,
        foodLicenseNo: form.foodLicenseNo.trim() || undefined,
        logoUrl: form.logoUrl.trim() || undefined,
        invoiceAddress: form.invoiceAddress.trim() || undefined,
        invoiceCity: form.invoiceCity.trim() || undefined,
        invoiceState: form.invoiceState.trim() || undefined,
        invoicePincode: form.invoicePincode.trim() || undefined,
      });
      Alert.alert('Saved', 'Invoice print header updated for this branch.');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading invoice settings…" />;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title="Invoice print header"
        subtitle={branch?.name}
        onBack={() => navigation.goBack()}
      />
      <Text style={styles.hint}>
        Shown on thermal bills for this branch (child company uses this branch profile, not factory
        defaults). Branch code is not printed in the shop name.
      </Text>

      <HrmFieldLabel>Shop name on invoice</HrmFieldLabel>
      <HrmTextInput
        value={form.invoiceName}
        onChangeText={(invoiceName) => setForm((f) => ({ ...f, invoiceName }))}
        placeholder="Store display name"
      />

      <HrmFieldLabel>Short display name (optional)</HrmFieldLabel>
      <HrmTextInput
        value={form.displayName}
        onChangeText={(displayName) => setForm((f) => ({ ...f, displayName }))}
      />

      <HrmFieldLabel>Invoice address</HrmFieldLabel>
      <HrmTextInput
        value={form.invoiceAddress}
        onChangeText={(invoiceAddress) => setForm((f) => ({ ...f, invoiceAddress }))}
        multiline
      />

      <HrmFieldLabel>City</HrmFieldLabel>
      <HrmTextInput
        value={form.invoiceCity}
        onChangeText={(invoiceCity) => setForm((f) => ({ ...f, invoiceCity }))}
      />

      <HrmFieldLabel>State</HrmFieldLabel>
      <HrmTextInput
        value={form.invoiceState}
        onChangeText={(invoiceState) => setForm((f) => ({ ...f, invoiceState }))}
      />

      <HrmFieldLabel>Pincode</HrmFieldLabel>
      <HrmTextInput
        value={form.invoicePincode}
        onChangeText={(invoicePincode) => setForm((f) => ({ ...f, invoicePincode }))}
        keyboardType="number-pad"
      />

      <HrmFieldLabel>GSTIN</HrmFieldLabel>
      <HrmTextInput
        value={form.gstin}
        onChangeText={(gstin) => setForm((f) => ({ ...f, gstin }))}
        autoCapitalize="characters"
      />

      <HrmFieldLabel>FSSAI licence no.</HrmFieldLabel>
      <HrmTextInput
        value={form.foodLicenseNo}
        onChangeText={(foodLicenseNo) => setForm((f) => ({ ...f, foodLicenseNo }))}
      />

      <HrmFieldLabel>Logo URL (optional)</HrmFieldLabel>
      <HrmTextInput
        value={form.logoUrl}
        onChangeText={(logoUrl) => setForm((f) => ({ ...f, logoUrl }))}
        placeholder="https://…"
        autoCapitalize="none"
      />

      <View style={{ height: 12 }} />
      <PrimaryButton label={saving ? 'Saving…' : 'Save invoice header'} onPress={save} loading={saving} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, color: TRADE_DESK.muted, marginBottom: 14, lineHeight: 18 },
});
