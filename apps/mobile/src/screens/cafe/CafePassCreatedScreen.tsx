import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { formatInr } from '../../lib/format';
import { CafeStackParamList } from '../../navigation/types';
import { CafePassDigitalCard, type CafePassCardModel } from '../../components/cafe/CafePassDigitalCard';
import { PassActionsRow } from '../../components/cafe/passes/PassActions';
import { PassPrimaryButton } from '../../components/cafe/passes/PassesUi';
import { PassShareSheet } from '../../components/cafe/passes/PassShareSheet';
import { usePassShareActions } from '../../lib/use-pass-share-actions';
import { LoadingState } from '../../components/ui';

type Route = RouteProp<CafeStackParamList, 'CafePassCreated'>;

export function CafePassCreatedScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [card, setCard] = useState<CafePassCardModel | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.passShareCard(params.passId);
      const share = unwrapData<{
        cafeName: string;
        customerName: string;
        mobile: string;
        planName: string;
        passId: string;
        validFrom: string;
        validTo: string;
        daysLeft: number;
        totalDays: number;
        rulesSummary: string[];
        priceMonthly?: number | null;
      }>(res.data);
      setCard({
        cafeName: share.cafeName,
        planName: share.planName ?? params.planName,
        customerName: share.customerName ?? params.customerName,
        mobile: share.mobile,
        passId: share.passId,
        validFrom: share.validFrom,
        validTo: share.validTo,
        daysLeft: share.daysLeft,
        totalDays: share.totalDays,
        rulesSummary: share.rulesSummary ?? [],
        priceMonthly: share.priceMonthly ?? params.price,
      });
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void load();
  }, [load]);

  const share = usePassShareActions(params.passId, card);

  if (loading || !card) return <LoadingState message="Preparing pass…" />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}>
        <View style={{ alignItems: 'center', paddingVertical: 24 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' }}>
            <Icon source="check" size={32} color="#15803d" />
          </View>
          <Text style={{ fontSize: 20, fontWeight: '900', marginTop: 16 }}>Pass created successfully</Text>
          <Text style={{ marginTop: 8, fontWeight: '700' }}>{params.customerName}</Text>
          <Text style={{ marginTop: 4, color: theme.colors.onSurfaceVariant }}>
            {params.planName} · {formatInr(params.price)}
          </Text>
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          <CafePassDigitalCard data={card} qrRef={share.qrRef} compact />
        </View>
        <PassActionsRow
          actions={[
            { key: 'wa', label: 'WhatsApp', icon: 'whatsapp', onPress: () => void share.whatsApp() },
            { key: 'share', label: 'Share', icon: 'share-variant', onPress: () => share.setShareOpen(true) },
            { key: 'dl', label: 'Download', icon: 'download', onPress: () => share.shareQr() },
            { key: 'print', label: 'Print', icon: 'printer', onPress: () => share.printHint() },
          ]}
        />
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 12, backgroundColor: theme.colors.background }}>
        <PassPrimaryButton
          label="Done"
          onPress={() => {
            navigation.navigate('CafeTabs', { screen: 'CafePasses' });
          }}
        />
      </View>
      <PassShareSheet
        visible={share.shareOpen}
        onClose={() => share.setShareOpen(false)}
        options={[
          { key: 'wa', label: 'WhatsApp', icon: 'whatsapp', onPress: () => void share.whatsApp() },
          { key: 'sh', label: 'Share', icon: 'share-variant', onPress: () => void share.systemShare() },
          { key: 'dl', label: 'Download QR', icon: 'download', onPress: () => share.shareQr() },
          { key: 'pr', label: 'Print', icon: 'printer', onPress: () => share.printHint() },
        ]}
      />
    </View>
  );
}
