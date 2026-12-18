import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { inr, T } from '../biller/ui';

export type SalesMixPeriod = {
  cash?: number;
  upi?: number;
  card?: number;
  credit?: number;
  other?: number;
  grossSales?: number;
};

export type BusinessSalesReport = {
  dtd?: SalesMixPeriod;
  mtd?: SalesMixPeriod;
  ytd?: SalesMixPeriod;
};

const ROWS = [
  { key: 'cash' as const, label: 'Cash' },
  { key: 'upi' as const, label: 'UPI' },
  { key: 'card' as const, label: 'Card' },
  { key: 'credit' as const, label: 'Credit' },
  { key: 'other' as const, label: 'Other' },
];

function val(p: SalesMixPeriod | undefined, key: keyof SalesMixPeriod) {
  return inr(Number(p?.[key] ?? 0));
}

export function BusinessSalesMix({ report }: { report?: BusinessSalesReport | null }) {
  if (!report?.dtd && !report?.mtd) return null;

  return (
    <View style={s.card}>
      <Text style={s.title}>Sales by mode</Text>
      <Text style={s.sub}>DTD · MTD (bill totals)</Text>
      {ROWS.map((row) => (
        <View key={row.key} style={s.row}>
          <Text style={s.label}>{row.label}</Text>
          <Text style={s.amt}>{val(report.dtd, row.key)}</Text>
          <Text style={s.amt}>{val(report.mtd, row.key)}</Text>
        </View>
      ))}
      <View style={[s.row, s.totalRow]}>
        <Text style={s.labelBold}>Gross</Text>
        <Text style={s.amtBold}>{val(report.dtd, 'grossSales')}</Text>
        <Text style={s.amtBold}>{val(report.mtd, 'grossSales')}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
  },
  title: { fontSize: 15, fontWeight: '800', color: T.ink },
  sub: { fontSize: 11, color: T.muted, marginBottom: 10, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 6 },
  label: { flex: 1.2, fontSize: 12, color: T.muted, fontWeight: '600' },
  amt: { flex: 1, fontSize: 11, textAlign: 'right', color: T.ink, fontVariant: ['tabular-nums'] },
  totalRow: { borderTopWidth: 1, borderTopColor: T.line, marginTop: 6, paddingTop: 8 },
  labelBold: { flex: 1.2, fontSize: 12, color: T.ink, fontWeight: '800' },
  amtBold: { flex: 1, fontSize: 11, textAlign: 'right', color: T.leaf, fontWeight: '800' },
});
