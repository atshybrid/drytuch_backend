import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import { PassPrimaryButton } from '../../../components/cafe/passes/PassesUi';

type Route = RouteProp<CafeStackParamList, 'CafePassPlanForm'>;

export function CafePassPlanFormScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const readOnly = Boolean(params?.planId);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (readOnly) {
      setError('Plan edit is not available on API yet — create a new plan or use web admin.');
      return;
    }
    const priceMonthly = Number(price);
    if (!name.trim() || !Number.isFinite(priceMonthly) || priceMonthly < 0) {
      setError('Enter plan name and valid price');
      return;
    }
    setBusy(true);
    try {
      await cafeApi.createPassPlan({
        name: name.trim(),
        planType: 'FULL_DAY',
        priceMonthly,
        categories: ['LUNCH'],
      });
      navigation.goBack();
    } catch {
      setError('Could not save plan');
    } finally {
      setBusy(false);
    }
  }

  const previewPrice = Number(price);
  const previewValid = name.trim() && Number.isFinite(previewPrice);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 100 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', marginBottom: 16 }}>{readOnly ? 'Plan' : 'New pass plan'}</Text>
        <TextInput label="Plan name *" value={name} onChangeText={setName} mode="outlined" disabled={readOnly} style={{ marginBottom: 12 }} />
        <TextInput
          label="Price (₹ / month) *"
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          mode="outlined"
          disabled={readOnly}
          style={{ marginBottom: 16 }}
        />
        {previewValid ? (
          <View style={{ padding: 14, borderRadius: 12, backgroundColor: theme.colors.surfaceVariant, marginBottom: 16 }}>
            <Text style={{ fontWeight: '800' }}>{name.trim()}</Text>
            <Text style={{ marginTop: 4 }}>30 days · 1 meal/day (default rules)</Text>
            <Text style={{ marginTop: 8, fontWeight: '900', color: '#9a3412' }}>{formatInr(previewPrice)}</Text>
          </View>
        ) : null}
      </ScrollView>
      {!readOnly ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 12 }}>
          <PassPrimaryButton label={busy ? 'Saving…' : 'Save plan'} onPress={() => void save()} loading={busy} />
        </View>
      ) : null}
      <Snackbar visible={!!error} onDismiss={() => setError(null)}>{error}</Snackbar>
    </View>
  );
}
