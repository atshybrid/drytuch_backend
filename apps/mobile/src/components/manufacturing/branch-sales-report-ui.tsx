import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { IconButton, Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr, formatIstDateTime } from '../../lib/format';
import type { TreasuryPeriod } from './treasury-period-picker';
import {
  calendarDateFromPicker,
  salesPeriodForPreset,
  type SalesReportPeriodPreset,
} from '../../screens/manufacturing/sales/sales-report-period';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { MfgIcon } from '../mfg-icons';
import {
  ThermalReceiptPaper,
  ThermalReceiptRule,
  ThermalReceiptRow,
  thermalReceiptStyles as trs,
} from './thermal-receipt-ui';
import { retailPaymentDisplayLabel } from '../../screens/manufacturing/sales/split-payment-utils';
import { formatLotExpirySubtitle } from '../../screens/manufacturing/sales/sale-utils';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

export type SalesReportPeriod = 'today' | 'week' | 'month' | 'custom';

export type SalesReportBillRow = {
  id: string;
  billNo: string;
  billDate: string;
  createdAt?: string;
  customerName?: string;
  soldByName?: string;
  soldByCode?: string;
  createdBy?: string;
  retailBranchId?: string;
  branchName?: string;
  legalEntityId?: string;
  paymentMode?: string;
  paymentLabel?: string;
  payments?: Array<{ paymentMode?: string; amount?: number }>;
  grandTotal: number;
  lineCount?: number;
  status?: string;
};

export type SalesPaymentMix = { cash: number; upi: number; card: number };

export { salesPeriodForPreset } from '../../screens/manufacturing/sales/sales-report-period';

function formatPeriodRange(period: TreasuryPeriod): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  if (period.from === period.to) return fmt(period.from);
  return `${fmt(period.from)} – ${fmt(period.to)}`;
}

function retailDiscountLabelFromBill(bill: Record<string, unknown> | null | undefined): string {
  const notes = bill?.notes != null ? String(bill.notes) : '';
  const flat = notes.match(/Retail discount ₹([\d,.]+)\s*\(code\s+([^)]+)\)/i);
  if (flat) return `Coupon ${flat[2].trim()}`;
  const pct = notes.match(/Retail discount ([\d.]+)%\s*\(code\s+([^)]+)\)/i);
  if (pct) return `Coupon ${pct[2].trim()} (${pct[1]}%)`;
  return 'Retail discount';
}

function paymentLabel(
  mode?: string,
  payments?: SalesReportBillRow['payments'],
  label?: string,
) {
  return retailPaymentDisplayLabel(mode, payments, label);
}

function formatBillDate(iso: string) {
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function SalesReportAppBar({
  title = 'Sales report',
  branchName,
  subtitle,
  search,
  onSearchChange,
  onBack,
  searchPlaceholder = 'Bill no., customer or biller',
  onScanPress,
}: {
  title?: string;
  branchName: string;
  subtitle?: string;
  search: string;
  onSearchChange: (v: string) => void;
  onBack: () => void;
  searchPlaceholder?: string;
  onScanPress?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.appBar, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.appBarTop}>
        <Pressable onPress={onBack} style={styles.appBarBack} hitSlop={10} accessibilityLabel="Go back">
          <View style={styles.backChevron}>
            <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.text} />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.appBarTitle}>{title}</Text>
          <Text style={styles.appBarSub} numberOfLines={1}>
            {subtitle ? `${branchName} · ${subtitle}` : branchName}
          </Text>
        </View>
      </View>
      <View style={styles.appBarSearch}>
        <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder={searchPlaceholder}
          placeholderTextColor={TRADE_DESK.meta}
          style={styles.appBarSearchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCapitalize="characters"
          autoCorrect={false}
        />
        {onScanPress ? (
          <Pressable onPress={onScanPress} hitSlop={8} accessibilityLabel="Scan invoice barcode">
            <MfgIcon name="scan" size={22} color={TRADE_DESK.forest} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function SalesReportBillerFilter({
  billers,
  activeKey,
  onChange,
}: {
  billers: Array<{ key: string; label: string; count: number }>;
  activeKey: string | null;
  onChange: (key: string | null) => void;
}) {
  if (!billers.length) return null;
  return (
    <View style={styles.billerFilterWrap}>
      <Text style={styles.billerFilterTitle}>Biller</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.billerFilterRow}
        keyboardShouldPersistTaps="handled"
      >
      <Pressable
        onPress={() => onChange(null)}
        style={[styles.billerFilterChip, activeKey == null && styles.billerFilterChipOn]}
      >
        <Text style={[styles.billerFilterText, activeKey == null && styles.billerFilterTextOn]}>All billers</Text>
      </Pressable>
      {billers.map((b) => {
        const on = activeKey === b.key;
        return (
          <Pressable
            key={b.key}
            onPress={() => onChange(b.key)}
            style={[styles.billerFilterChip, on && styles.billerFilterChipOn]}
          >
            <Text style={[styles.billerFilterText, on && styles.billerFilterTextOn]} numberOfLines={1}>
              {b.label} ({b.count})
            </Text>
          </Pressable>
        );
      })}
      </ScrollView>
    </View>
  );
}

export function SalesReportPeriodTabs({
  period,
  onChange,
}: {
  period: TreasuryPeriod;
  onChange: (p: TreasuryPeriod) => void;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [dateField, setDateField] = useState<'from' | 'to' | null>(null);

  const preset = useMemo((): SalesReportPeriod => {
    const today = salesPeriodForPreset('today');
    const week = salesPeriodForPreset('week');
    const month = salesPeriodForPreset('month');
    if (period.from === today.from && period.to === today.to) return 'today';
    if (period.from === week.from && period.to === week.to) return 'week';
    if (period.from === month.from && period.to === month.to) return 'month';
    return 'custom';
  }, [period]);

  const activePreset: SalesReportPeriod = customOpen || dateField ? 'custom' : preset;

  const onPickDate = (field: 'from' | 'to', event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setDateField(null);
    if (event.type === 'dismissed' || !date) return;
    const v = calendarDateFromPicker(date);
    if (field === 'from') {
      const to = period.to < v ? v : period.to;
      onChange({ from: v, to });
    } else {
      const from = period.from > v ? v : period.from;
      onChange({ from, to: v });
    }
    if (Platform.OS === 'ios') setDateField(null);
  };

  const tabs: Array<{ id: SalesReportPeriod; label: string }> = [
    { id: 'today', label: 'Today' },
    { id: 'week', label: '7 days' },
    { id: 'month', label: 'Month' },
    { id: 'custom', label: 'Custom' },
  ];

  return (
    <View style={styles.periodBlock}>
      <View style={styles.periodRow}>
        {tabs.map((t) => {
          const on = activePreset === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                if (t.id === 'custom') {
                  setCustomOpen(true);
                  setDateField('from');
                  return;
                }
                setCustomOpen(false);
                onChange(salesPeriodForPreset(t.id as SalesReportPeriodPreset));
              }}
              style={[styles.periodChip, on && styles.periodChipOn]}
            >
              <Text style={[styles.periodChipText, on && styles.periodChipTextOn]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {preset === 'custom' || customOpen || dateField ? (
        <View style={styles.periodDateRow}>
          <Pressable onPress={() => setDateField('from')} style={styles.periodDateBox}>
            <Text style={styles.periodDateLbl}>From</Text>
            <Text style={styles.periodDateVal}>{period.from}</Text>
          </Pressable>
          <Text style={styles.periodDateSep}>→</Text>
          <Pressable onPress={() => setDateField('to')} style={styles.periodDateBox}>
            <Text style={styles.periodDateLbl}>To</Text>
            <Text style={styles.periodDateVal}>{period.to}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.periodRangeHint}>{formatPeriodRange(period)}</Text>
      )}
      {dateField ? (
        <DateTimePicker
          value={new Date(`${(dateField === 'to' ? period.to : period.from) || calendarDateFromPicker(new Date())}T12:00:00+05:30`)}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(e, d) => onPickDate(dateField, e, d)}
        />
      ) : null}
    </View>
  );
}

export function SalesReportSummaryHero({
  totalSales,
  billCount,
  taxTotal,
  periodLabel,
  paymentMix,
}: {
  totalSales: number;
  billCount: number;
  taxTotal: number;
  periodLabel: string;
  paymentMix?: SalesPaymentMix;
}) {
  return (
    <View style={styles.heroWrap}>
      <View style={[styles.heroMain, cardShadow]}>
        <Text style={styles.heroEyebrow}>{periodLabel.toUpperCase()}</Text>
        <Text style={styles.heroValue}>{formatInr(totalSales)}</Text>
        <Text style={styles.heroMeta}>Total sales</Text>
        {paymentMix ? (
          <View style={styles.payMixRow}>
            <View style={styles.payMixCell}>
              <Text style={styles.payMixLbl}>Cash</Text>
              <Text style={styles.payMixVal}>{formatInr(paymentMix.cash)}</Text>
            </View>
            <View style={styles.payMixDivider} />
            <View style={styles.payMixCell}>
              <Text style={styles.payMixLbl}>UPI</Text>
              <Text style={styles.payMixVal}>{formatInr(paymentMix.upi)}</Text>
            </View>
            <View style={styles.payMixDivider} />
            <View style={styles.payMixCell}>
              <Text style={styles.payMixLbl}>Card</Text>
              <Text style={styles.payMixVal}>{formatInr(paymentMix.card)}</Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={styles.heroSideRow}>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="receipt" size={20} color={TRADE_DESK.forest} />
          <Text style={styles.heroSideValue}>{billCount}</Text>
          <Text style={styles.heroSideLbl}>Bills</Text>
        </View>
        <View style={[styles.heroSide, cardShadow]}>
          <MfgIcon name="wallet" size={20} color={TRADE_DESK.earth} />
          <Text style={styles.heroSideValue}>{formatInr(taxTotal)}</Text>
          <Text style={styles.heroSideLbl}>GST</Text>
        </View>
      </View>
    </View>
  );
}

function payAccent(mode?: string, payments?: SalesReportBillRow['payments']): { bg: string; text: string } {
  const label = retailPaymentDisplayLabel(mode, payments);
  if (label.includes('UPI')) return { bg: '#E8F4FD', text: '#1565C0' };
  if (label.includes('Card')) return { bg: '#F3E8FF', text: '#6D28D9' };
  if (label.includes('+')) return { bg: '#FFF4E5', text: '#E65100' };
  const m = (mode ?? 'CASH').toUpperCase();
  if (m === 'UPI') return { bg: '#E8F4FD', text: '#1565C0' };
  if (m === 'BANK') return { bg: '#F3E8FF', text: '#6D28D9' };
  return { bg: TRADE_DESK.heroBg, text: TRADE_DESK.forest };
}

export function SalesReportBillCard({
  bill,
  onPress,
  cardHint = 'Tap for thermal slip',
}: {
  bill: SalesReportBillRow;
  onPress: () => void;
  cardHint?: string;
}) {
  const when = bill.createdAt ? formatIstDateTime(bill.createdAt) : formatBillDate(bill.billDate);
  const payLabel = paymentLabel(bill.paymentMode, bill.payments, bill.paymentLabel);
  const pay = payAccent(bill.paymentMode, bill.payments);
  const items = bill.lineCount ?? 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.billCardOuter, cardShadow, pressed && { transform: [{ scale: 0.99 }] }]}
    >
      <View style={styles.billAccent} />
      <View style={styles.billCardBody}>
        <View style={styles.billCardTop}>
          <View style={styles.billIconWrap}>
            <MfgIcon name="receipt" size={22} color={TRADE_DESK.forest} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.billNoRow}>
              <Text style={styles.billNo}>{bill.billNo}</Text>
              <View style={[styles.payPill, { backgroundColor: pay.bg }]}>
                <Text style={[styles.payPillText, { color: pay.text }]}>{payLabel}</Text>
              </View>
            </View>
            {bill.branchName ? (
              <Text style={styles.billBranch} numberOfLines={1}>{bill.branchName}</Text>
            ) : null}
            <Text style={styles.billCustomer} numberOfLines={1}>{bill.customerName ?? 'Walk-in customer'}</Text>
            {bill.soldByName ? (
              <Text style={styles.billBiller} numberOfLines={1}>
                Biller: {bill.soldByName}
                {bill.soldByCode ? ` · ${bill.soldByCode}` : ''}
              </Text>
            ) : null}
            <Text style={styles.billMetaLine}>
              {when}{items > 0 ? ` · ${items} item${items === 1 ? '' : 's'}` : ''}
            </Text>
          </View>
          <View style={styles.amountOrb}>
            <Text style={styles.amountOrbText}>{formatInr(bill.grandTotal)}</Text>
          </View>
        </View>
        <View style={styles.billCardHint}>
          <Text style={styles.billCardHintText}>{cardHint}</Text>
          <MfgIcon name="chevron-right" size={16} color={TRADE_DESK.forestMuted} />
        </View>
      </View>
    </Pressable>
  );
}

type BillLine = {
  lotNo?: string | null;
  expiryDate?: string | null;
  productName?: string;
  quantity?: number;
  rate?: number;
  lineTotal?: number;
  gstPercent?: number;
};

export function SalesReportInvoiceSheet({
  visible,
  onClose,
  loading,
  bill,
  branchName,
  previewRow,
  onStartReturn,
  onReprint,
  reprintBusy,
  printerReady,
}: {
  visible: boolean;
  onClose: () => void;
  loading: boolean;
  bill: Record<string, unknown> | null;
  branchName?: string;
  /** List row fallback when detail API is slow or partial */
  previewRow?: SalesReportBillRow | null;
  onStartReturn?: () => void;
  onReprint?: () => void;
  reprintBusy?: boolean;
  printerReady?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const lines = (bill?.lines as BillLine[] | undefined) ?? [];
  const billNo = String(bill?.billNo ?? previewRow?.billNo ?? '—');
  const customer = String(bill?.customerName ?? previewRow?.customerName ?? 'Walk-in customer');
  const grandTotal = Number(bill?.grandTotal ?? previewRow?.grandTotal ?? 0);
  const tax = Number(bill?.taxAmount ?? 0);
  const subtotalTaxable = Number(bill?.subtotal ?? 0);
  const discount = Number(bill?.cashDiscountTotal ?? 0);
  const lineGross = lines.reduce((s, l) => s + Number(l.lineTotal ?? 0), 0);
  const beforeDiscount = lineGross > 0 ? lineGross : subtotalTaxable + tax;
  const discountLabel = discount > 0 ? retailDiscountLabelFromBill(bill) : 'Discount';
  const billPayments = (bill?.payments as SalesReportBillRow['payments']) ?? previewRow?.payments;
  const payment = paymentLabel(
    bill?.paymentMode != null ? String(bill.paymentMode) : previewRow?.paymentMode,
    billPayments,
    undefined,
  );
  const billDate = bill?.billDate != null
    ? formatBillDate(String(bill.billDate))
    : previewRow?.billDate
      ? formatBillDate(previewRow.billDate)
      : '';
  const hasDetail = bill != null && (lines.length > 0 || bill.subtotal != null);
  const store = branchName?.trim() || 'Gumasta branch';

  return (
    <Portal>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <Pressable style={styles.receiptBackdrop} onPress={onClose}>
          <Pressable style={[styles.receiptSheet, { paddingBottom: insets.bottom + spacing.sm }]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.receiptSheetHead}>
              <View style={styles.receiptHandle} />
              <View style={styles.receiptHeadRow}>
                <Text style={styles.receiptHeadTitle}>Invoice slip</Text>
                <IconButton icon="close" size={22} onPress={onClose} />
              </View>
            </View>

            {loading ? (
              <View style={styles.sheetLoading}>
                <ActivityIndicator color={TRADE_DESK.forest} />
                <Text style={styles.sheetLoadingText}>Printing preview…</Text>
              </View>
            ) : grandTotal <= 0 && !hasDetail ? (
              <Text style={styles.sheetEmpty}>Could not load this bill.</Text>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: spacing.xl }}
              >
                <ThermalReceiptPaper>
                  <Text style={trs.store}>{store}</Text>
                  <Text style={trs.storeSub}>Tax invoice · retail sale</Text>
                  <Text style={trs.billNo}>{billNo}</Text>
                  <Text style={trs.meta}>
                    {billDate}
                    {'\n'}
                    {customer}
                    {'\n'}
                    {payment}
                  </Text>

                  <ThermalReceiptRule label="ITEMS" />
                  {lines.length > 0 ? (
                    lines.map((l, i) => {
                      const lotLine = formatLotExpirySubtitle(l.lotNo, l.expiryDate);
                      return (
                        <View key={`${l.productName}-${i}`}>
                          <ThermalReceiptRow
                            left={`${l.quantity ?? 0}× ${(l.productName ?? 'Item').slice(0, 22)}`}
                            right={formatInr(Number(l.lineTotal ?? 0))}
                          />
                          {lotLine ? (
                            <Text style={styles.receiptLotLine}>{lotLine}</Text>
                          ) : null}
                        </View>
                      );
                    })
                  ) : (
                    <ThermalReceiptRow
                      left={`${previewRow?.lineCount ?? 1} line(s) · see counter`}
                      right={formatInr(grandTotal)}
                    />
                  )}

                  <ThermalReceiptRule />
                  <ThermalReceiptRow left="Subtotal" right={formatInr(beforeDiscount)} />
                  {tax > 0 && discount <= 0 ? (
                    <ThermalReceiptRow left="GST" right={formatInr(tax)} />
                  ) : null}
                  {discount > 0 ? (
                    <ThermalReceiptRow left={discountLabel} right={`-${formatInr(discount)}`} />
                  ) : null}
                  <ThermalReceiptRule label="TOTAL" />
                  <Text style={trs.grand}>{formatInr(grandTotal)}</Text>
                  <Text style={trs.thanks}>Thank you · Gumasta ERP</Text>
                </ThermalReceiptPaper>

                {!hasDetail && bill == null && previewRow ? (
                  <Text style={styles.partialNote}>Line detail unavailable — summary from list.</Text>
                ) : null}
                {bill?.status ? (
                  <Text style={styles.statusNote}>Status · {String(bill.status).replace(/_/g, ' ')}</Text>
                ) : null}
                {onReprint && bill ? (
                  <Pressable
                    onPress={onReprint}
                    disabled={Boolean(reprintBusy)}
                    style={({ pressed }) => [
                      styles.reprintBtn,
                      pressed && !reprintBusy && { opacity: 0.92 },
                      reprintBusy && { opacity: 0.6 },
                    ]}
                  >
                    {reprintBusy ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <MfgIcon name="printer" size={20} color="#fff" />
                    )}
                    <Text style={styles.reprintBtnText}>
                      {reprintBusy ? 'Printing…' : 'Reprint receipt'}
                    </Text>
                  </Pressable>
                ) : null}
                {onReprint && bill && printerReady === false ? (
                  <Text style={styles.printerHint}>
                    Pair a printer under More → Printer to reprint.
                  </Text>
                ) : null}
                {onStartReturn ? (
                  <Pressable onPress={onStartReturn} style={styles.returnBtn}>
                    <Text style={styles.returnBtnText}>Return items from this bill</Text>
                  </Pressable>
                ) : null}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  appBar: {
    backgroundColor: TRADE_DESK.bg,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
  },
  appBarTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  appBarBack: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  backChevron: { transform: [{ rotate: '180deg' }] },
  appBarTitle: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  appBarSub: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  appBarSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
    minHeight: 46,
    ...cardShadow,
  },
  appBarSearchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: TRADE_DESK.text, paddingVertical: 8 },
  periodBlock: { marginTop: spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm },
  periodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  periodDateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  periodDateBox: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  periodDateLbl: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  periodDateVal: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  periodDateSep: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.muted },
  periodRangeHint: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted },
  payMixRow: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.25)',
  },
  payMixCell: { flex: 1, alignItems: 'center' },
  payMixDivider: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.25)' },
  payMixLbl: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.75)', letterSpacing: 0.4 },
  payMixVal: { fontSize: 13, fontWeight: '800', color: '#fff', marginTop: 4 },
  periodChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  periodChipOn: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forestMuted },
  periodChipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  periodChipTextOn: { color: TRADE_DESK.forest },
  heroWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.md, gap: spacing.sm },
  heroMain: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 18,
    padding: spacing.lg,
  },
  heroEyebrow: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.75)', letterSpacing: 0.8 },
  heroValue: { fontSize: 34, fontWeight: '800', color: '#fff', marginTop: 4, letterSpacing: -0.5 },
  heroMeta: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  heroSideRow: { flexDirection: 'row', gap: spacing.sm },
  heroSide: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    alignItems: 'flex-start',
    gap: 4,
  },
  heroSideValue: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  heroSideLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  billCardOuter: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: 'row',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  billAccent: { width: 4, backgroundColor: TRADE_DESK.forest },
  billCardBody: { flex: 1, padding: spacing.md },
  billCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  billIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  billNoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  billNo: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.forest, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: undefined }) },
  payPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  payPillText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.3 },
  billBranch: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 2 },
  billCustomer: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text, marginTop: 4 },
  billBiller: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.forest, marginTop: 2 },
  billerFilterWrap: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  billerFilterTitle: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 13,
    fontWeight: '800',
    color: TRADE_DESK.textSecondary,
    letterSpacing: 0.2,
  },
  billerFilterRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  billerFilterChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
    maxWidth: 200,
  },
  billerFilterChipOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  billerFilterText: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.textSecondary },
  billerFilterTextOn: { color: '#FFF' },
  billMetaLine: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  amountOrb: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: 110,
  },
  amountOrbText: { fontSize: 13, fontWeight: '800', color: '#fff', textAlign: 'right' },
  billCardHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.divider,
  },
  billCardHintText: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.forestMuted },
  receiptBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 20, 0.55)',
    justifyContent: 'flex-end',
  },
  receiptSheet: {
    backgroundColor: TRADE_DESK.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '88%',
  },
  receiptSheetHead: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  receiptHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: TRADE_DESK.divider,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  receiptHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  receiptHeadTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text, marginLeft: spacing.sm },
  receiptLotLine: {
    fontSize: 9,
    fontWeight: '600',
    color: TRADE_DESK.meta,
    paddingHorizontal: spacing.sm,
    marginBottom: 4,
  },
  partialNote: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  sheetLoading: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  sheetLoadingText: { color: TRADE_DESK.muted, fontWeight: '600' },
  sheetEmpty: { padding: spacing.xl, textAlign: 'center', color: TRADE_DESK.muted },
  statusNote: { marginTop: spacing.md, fontSize: 11, fontWeight: '600', color: TRADE_DESK.meta, textAlign: 'center' },
  returnBtn: {
    marginTop: spacing.lg,
    marginHorizontal: spacing.md,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: TRADE_DESK.forest,
    alignItems: 'center',
    backgroundColor: TRADE_DESK.kpi.sales.bg,
  },
  returnBtnText: { fontWeight: '800', color: TRADE_DESK.forest, fontSize: 15 },
  reprintBtn: {
    marginTop: spacing.lg,
    marginHorizontal: spacing.md,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.forest,
  },
  reprintBtnText: { fontWeight: '800', color: '#fff', fontSize: 15 },
  printerHint: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
});
