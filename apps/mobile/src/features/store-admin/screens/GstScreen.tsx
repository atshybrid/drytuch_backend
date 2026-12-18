import React, { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  BigHeader,
  Btn,
  Card,
  CardHeader,
  Chips,
  CountUp,
  KV,
  NavHeader,
  Note,
  Pill,
  Rise,
  Screen,
  T,
} from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { GST_BASE, GST_PERIODS } from '../data/sample';
import { formatINR } from '../lib/orders';
import { api, USE_SAMPLE } from '../api/client';
import { gstRangeForKey, mapGstr1Response, type GstSummaryView } from '../lib/gst-periods';

/** Shared by owner (pushed from Store menu) and CA (root screen, no tabs). Read-only. */
export default function GstScreen() {
  const { c, store } = useTheme();
  const { role, showToast } = useApp();
  const isRoot = !useNavigation().canGoBack();
  const [period, setPeriod] = useState('nov');
  const [loading, setLoading] = useState(!USE_SAMPLE);
  const [live, setLive] = useState<GstSummaryView | null>(null);

  const p = GST_PERIODS.find((x) => x.key === period)!;
  const sampleFactor = p.factor;

  const load = useCallback(async () => {
    if (USE_SAMPLE) return;
    setLoading(true);
    try {
      const range = gstRangeForKey(period);
      const raw = await api.gstr1(range.from, range.to);
      setLive(mapGstr1Response(raw));
    } catch {
      setLive(null);
      showToast('Could not load GSTR-1');
    } finally {
      setLoading(false);
    }
  }, [period, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const view: GstSummaryView = USE_SAMPLE
    ? {
        taxable: GST_BASE.taxable * sampleFactor,
        outputTax: GST_BASE.tax * sampleFactor,
        igst: GST_BASE.igst * sampleFactor,
        cgstSgst: GST_BASE.cgstSgst * sampleFactor,
        invoiceCount: Math.round(GST_BASE.invoices * sampleFactor),
        rates: GST_BASE.rates.map((x) => ({
          rate: x.rate,
          taxable: x.taxable * sampleFactor,
          tax: x.tax * sampleFactor,
        })),
        placeRows: [
          { label: 'Telangana (intra-state)', amount: 20000 * sampleFactor },
          { label: 'Other states', amount: 51820 * sampleFactor },
        ],
      }
    : live ?? {
        taxable: 0,
        outputTax: 0,
        igst: 0,
        cgstSgst: 0,
        invoiceCount: 0,
        rates: [],
        placeRows: [],
      };

  const r = (n: number) => formatINR(n);
  const ca = role === 'ca';

  return (
    <Screen>
      {isRoot ? (
        <BigHeader title="GSTR-1" subtitle={store.name} />
      ) : (
        <NavHeader title="GST · GSTR-1" subtitle="Read-only compliance view" />
      )}
      {ca ? (
        <Note
          tone="info"
          icon="user-check"
          title="Accountant access"
          body="You can view and export GSTR-1. Orders and settings stay with the store owner."
        />
      ) : null}
      <Chips
        items={GST_PERIODS.map((x) => ({ key: x.key, label: x.label }))}
        value={period}
        onChange={setPeriod}
      />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={c.primary} />
      ) : (
        <>
          <Rise i={1} style={[styles.hero, { backgroundColor: c.text }]}>
            <T v="small" color={c.bg} style={{ opacity: 0.7 }}>
              Total tax liability · {p.label}
            </T>
            <CountUp key={period} to={view.outputTax} v="h1" style={{ color: c.bg }} />
          </Rise>
          <View style={styles.grid}>
            {[
              ['Taxable value', r(view.taxable)],
              ['Invoices', String(view.invoiceCount)],
              ['IGST', r(view.igst)],
              ['CGST + SGST', r(view.cgstSgst)],
            ].map(([k, v], i) => (
              <Rise
                key={k}
                i={i + 2}
                style={StyleSheet.flatten([
                  styles.cell,
                  { backgroundColor: c.surface, borderColor: c.line },
                ])}
              >
                <T v="small">{k}</T>
                <T v="money">{v}</T>
              </Rise>
            ))}
          </View>
          <Card i={6}>
            <CardHeader title="B2C small · by rate" right={<Pill label="Table 7" />} />
            <View style={styles.tr}>
              <T v="label" style={styles.c1}>
                Rate
              </T>
              <T v="label" style={styles.cn}>
                Taxable
              </T>
              <T v="label" style={styles.cn}>
                Tax
              </T>
            </View>
            {view.rates.map((x) => (
              <View
                key={x.rate}
                style={[styles.tr, { borderTopWidth: 1, borderTopColor: c.line }]}
              >
                <T v="bodyStrong" style={styles.c1}>
                  {x.rate}
                </T>
                <T style={styles.cn}>{r(x.taxable)}</T>
                <T style={styles.cn}>{r(x.tax)}</T>
              </View>
            ))}
          </Card>
          {view.placeRows.length > 0 ? (
            <Card i={7}>
              <CardHeader title="Place of supply" />
              {view.placeRows.map((row) => (
                <KV key={row.label} k={row.label} v={r(row.amount)} />
              ))}
            </Card>
          ) : null}
          <Btn
            title="Export CSV"
            icon="download"
            style={{ marginTop: 14 }}
            onPress={() => showToast(`GSTR-1 CSV for ${p.label} — use web admin for file download`)}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, padding: 16, marginTop: 14, gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  cell: { width: '48.4%', padding: 14, borderRadius: 18, borderWidth: 1, gap: 4 },
  tr: { flexDirection: 'row', paddingVertical: 10 },
  c1: { flex: 0.8 },
  cn: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
