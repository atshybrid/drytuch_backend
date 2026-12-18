import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { formatPassDateShort } from '../../lib/pass-card-format';
import { formatPassDisplayId } from '../../lib/cafe-pass-types';
import { CafeStackParamList } from '../../navigation/types';
import { PassActionsRow } from '../../components/cafe/passes/PassActions';
import { usePassShareActions } from '../../lib/use-pass-share-actions';
import { LoadingState } from '../../components/ui';
import type { CafePassCardModel } from '../../components/cafe/CafePassDigitalCard';

type Route = RouteProp<CafeStackParamList, 'CafePassQr'>;

export function CafePassQrScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [card, setCard] = useState<CafePassCardModel | null>(null);

  const load = useCallback(async () => {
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
    }>(res.data);
    setCard({
      cafeName: share.cafeName,
      planName: share.planName,
      customerName: share.customerName,
      mobile: share.mobile,
      passId: share.passId,
      validFrom: share.validFrom,
      validTo: share.validTo,
      daysLeft: share.daysLeft,
      totalDays: share.totalDays,
      rulesSummary: share.rulesSummary ?? [],
    });
  }, [params.passId]);

  useEffect(() => {
    void load();
  }, [load]);

  const share = usePassShareActions(params.passId, card);

  if (!card) return <LoadingState />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}>
        <Pressable onPress={() => navigation.goBack()} style={{ padding: 8 }}>
          <Icon source="arrow-left" size={22} />
        </Pressable>
        <Text style={{ fontSize: 18, fontWeight: '800' }}>Pass QR</Text>
      </View>
      <ScrollView contentContainerStyle={{ alignItems: 'center', padding: 24, paddingBottom: insets.bottom + 24 }}>
        <Text style={{ fontWeight: '800', fontSize: 17 }}>{card.customerName}</Text>
        <Text style={{ marginTop: 4, color: theme.colors.onSurfaceVariant }}>{card.planName}</Text>
        <View style={{ marginVertical: 24, padding: 16, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: theme.colors.outlineVariant }}>
          <QRCode value={card.passId} size={240} quietZone={12} />
        </View>
        <Text style={{ fontSize: 12, opacity: 0.6 }}>Pass ID {formatPassDisplayId(card.passId)}</Text>
        <Text style={{ fontSize: 12, marginTop: 4, opacity: 0.6 }}>
          Valid till {formatPassDateShort(card.validTo)}
        </Text>
        <Text style={{ marginTop: 16, textAlign: 'center', fontWeight: '600' }}>Show this QR at the counter</Text>
        <PassActionsRow
          actions={[
            { key: 'share', label: 'Share', icon: 'share-variant', onPress: () => void share.systemShare() },
            { key: 'dl', label: 'Download', icon: 'download', onPress: () => share.shareQr() },
            { key: 'print', label: 'Print', icon: 'printer', onPress: () => share.printHint() },
          ]}
        />
      </ScrollView>
    </View>
  );
}
