import React from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Text } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { formatPassDateShort } from '../../lib/pass-card-format';

export type CafePassCardModel = {
  cafeName: string;
  planName: string;
  customerName: string;
  mobile: string;
  passId: string;
  validFrom: string;
  validTo: string;
  daysLeft: number;
  totalDays: number;
  rulesSummary: string[];
  priceMonthly?: number | null;
  statusLabel?: string;
};

type Props = {
  data: CafePassCardModel;
  qrRef?: React.MutableRefObject<{ toDataURL: (cb: (url: string) => void) => void } | null>;
  compact?: boolean;
};

export function CafePassDigitalCard({ data, qrRef, compact }: Props) {
  const qrSize = compact ? 140 : 176;
  return (
    <View
      style={{
        borderRadius: 20,
        overflow: 'hidden',
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#0f172a',
        shadowOpacity: 0.06,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
      }}
    >
      <View style={{ backgroundColor: '#9a3412', paddingHorizontal: 18, paddingVertical: compact ? 12 : 16 }}>
        <Text variant="titleLarge" style={{ color: '#fff', fontWeight: '900' }}>
          {data.cafeName}
        </Text>
        <Text style={{ color: '#ffedd5', marginTop: 4, fontSize: 12, fontWeight: '600' }}>Good food. Better days.</Text>
        <Text style={{ color: '#fff', marginTop: 10, fontWeight: '800', fontSize: 15 }}>{data.planName}</Text>
      </View>

      <View style={{ padding: compact ? 14 : 18 }}>
        <Text variant="titleMedium" style={{ fontWeight: '800' }}>{data.customerName}</Text>
        <Text variant="bodyMedium" style={{ opacity: 0.65, marginTop: 2 }}>+91 {data.mobile}</Text>

        <View
          style={{
            flexDirection: 'row',
            marginTop: 14,
            gap: 10,
          }}
        >
          <View style={{ flex: 1, backgroundColor: '#f8fafc', borderRadius: 12, padding: 10 }}>
            <Text variant="labelSmall" style={{ opacity: 0.5, fontWeight: '700' }}>VALID</Text>
            <Text variant="bodySmall" style={{ fontWeight: '700', marginTop: 2 }}>
              {formatPassDateShort(data.validFrom)} – {formatPassDateShort(data.validTo)}
            </Text>
          </View>
          <View style={{ flex: 1, backgroundColor: '#fff7ed', borderRadius: 12, padding: 10 }}>
            <Text variant="labelSmall" style={{ opacity: 0.55, fontWeight: '700' }}>DAYS</Text>
            <Text variant="titleMedium" style={{ fontWeight: '900', color: '#c2410c', marginTop: 0 }}>
              {data.daysLeft} left
            </Text>
            <Text variant="labelSmall" style={{ opacity: 0.5 }}>{data.totalDays} day plan</Text>
          </View>
        </View>

        {data.priceMonthly != null && data.priceMonthly > 0 ? (
          <Text variant="bodySmall" style={{ marginTop: 10, fontWeight: '700', opacity: 0.7 }}>
            Plan value {formatInr(data.priceMonthly)} / month
          </Text>
        ) : null}

        {data.rulesSummary.length > 0 ? (
          <View style={{ marginTop: 14 }}>
            <Text variant="labelLarge" style={{ fontWeight: '800', marginBottom: 8, opacity: 0.55 }}>
              Daily includes
            </Text>
            {data.rulesSummary.map((line, i) => (
              <View key={i} style={{ flexDirection: 'row', marginBottom: 6, paddingRight: 8 }}>
                <Text style={{ color: '#c2410c', fontWeight: '900', marginRight: 8 }}>•</Text>
                <Text variant="bodySmall" style={{ flex: 1, lineHeight: 18, opacity: 0.85 }}>{line}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ alignItems: 'center', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
          <QRCode
            getRef={(c) => {
              if (qrRef) qrRef.current = c;
            }}
            value={data.passId}
            size={qrSize}
            quietZone={10}
            backgroundColor="#ffffff"
            color="#0f172a"
          />
          <Text variant="labelSmall" style={{ marginTop: 10, opacity: 0.45, textAlign: 'center' }}>
            Scan at counter · Pass ID {data.passId.slice(0, 8)}…
          </Text>
        </View>

        {data.statusLabel ? (
          <Text variant="labelMedium" style={{ textAlign: 'center', marginTop: 10, fontWeight: '800', color: '#64748b' }}>
            {data.statusLabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
