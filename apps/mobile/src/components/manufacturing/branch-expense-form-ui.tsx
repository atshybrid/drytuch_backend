import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../mfg-icons';
import {
  ExpenseCategoryPickerSheet,
  categoryIcon,
  formatExpenseDate,
  parseExpenseAmount,
  sanitizeExpenseAmount,
} from '../branch-expenses-ui';
import { manufacturingApi } from '../../lib/api';
import { formatInr, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

type Receipt = { uri: string; name: string; type: string };

type PaidVia = 'CASH' | 'UPI' | 'BANK';

const PAY_MODES: Array<{ id: PaidVia; label: string; icon: 'wallet' | 'activity' | 'business' }> = [
  { id: 'CASH', label: 'Cash', icon: 'wallet' },
  { id: 'UPI', label: 'UPI', icon: 'activity' },
  { id: 'BANK', label: 'Card', icon: 'business' },
];

function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.section, cardShadow]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function BranchExpenseCreateForm({
  branchId,
  branchName,
  managerDesk,
  personalDesk,
  employeeId,
  onBack,
  onSubmitted,
}: {
  branchId: string;
  branchName: string;
  managerDesk?: boolean;
  /** Biller personal claim — 3-level approval */
  personalDesk?: boolean;
  employeeId?: string;
  onBack: () => void;
  onSubmitted: () => void;
}) {
  const insets = useSafeAreaInsets();
  const businessDate = todayIso();

  const [loadingCats, setLoadingCats] = useState(true);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [paidVia, setPaidVia] = useState<PaidVia>('CASH');
  const [remarks, setRemarks] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [saving, setSaving] = useState(false);
  const [catSheet, setCatSheet] = useState(false);

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const catMeta = categoryIcon(selectedCategory?.name ?? '');
  const amountValue = useMemo(() => parseExpenseAmount(amount), [amount]);
  const canSubmit = Boolean(categoryId && amountValue > 0 && title.trim());

  useEffect(() => {
    void (async () => {
      setLoadingCats(true);
      try {
        const res = await manufacturingApi.expenseCategories();
        const data = unwrapData<{ categories?: Array<{ id: string; name: string }> }>(res.data);
        const cats = data.categories ?? [];
        setCategories(cats);
        if (cats[0]) setCategoryId(cats[0].id);
      } catch {
        setCategories([]);
      } finally {
        setLoadingCats(false);
      }
    })();
  }, []);

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photo access to attach a receipt.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setReceipt({
      uri: asset.uri,
      name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
      type: asset.mimeType ?? 'image/jpeg',
    });
  };

  const submit = async () => {
    if (!canSubmit || saving) return;
    Keyboard.dismiss();
    setSaving(true);
    try {
      let receiptUrl: string | undefined;
      let receiptFileName: string | undefined;
      if (receipt) {
        const up = await manufacturingApi.uploadExpenseReceipt(receipt);
        const upData = unwrapData<{ url?: string; fileName?: string }>(up.data);
        receiptUrl = upData.url;
        receiptFileName = upData.fileName ?? receipt.name;
      }
      await manufacturingApi.createExpense({
        categoryId,
        expenseDate: businessDate,
        amount: amountValue,
        vendorName: vendorName.trim() || undefined,
        description: remarks.trim() ? `${title.trim()}\n${remarks.trim()}` : title.trim(),
        paidVia,
        retailBranchId: branchId,
        employeeId: personalDesk && employeeId ? employeeId : undefined,
        receiptUrl,
        receiptFileName,
      });
      onSubmitted();
      Alert.alert(
        'Expense saved',
        managerDesk
          ? 'Posted on today’s branch books.'
          : personalDesk
            ? 'Submitted — manager → accounts → owner approval.'
            : 'Sent to your manager for approval.',
      );
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const dockPad = Math.max(insets.bottom, 12);

  return (
    <View style={styles.root}>
      <View style={[styles.appBar, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.appBarRow}>
          <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Go back">
            <View style={styles.backChevron}>
              <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.text} />
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.appTitle}>Record expense</Text>
            <Text style={styles.appSub} numberOfLines={1}>{branchName}</Text>
          </View>
          <View style={styles.dateChip}>
            <MfgIcon name="calendar" size={14} color={TRADE_DESK.forest} />
            <Text style={styles.dateChipText}>Today</Text>
          </View>
        </View>
        <Text style={styles.appMeta}>
          Business date {formatExpenseDate(businessDate)} (IST) · backdating not allowed
        </Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <FormSection title="Amount" hint="Enter the total paid">
              <View style={styles.amountCard}>
                <Text style={styles.rupee}>₹</Text>
                <TextInput
                  value={amount}
                  onChangeText={(v) => setAmount(sanitizeExpenseAmount(v))}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={TRADE_DESK.meta}
                  style={styles.amountInput}
                  maxLength={12}
                  textAlign="right"
                />
              </View>
              <Text style={styles.amountHint}>
                {amountValue > 0 ? formatInr(amountValue) : 'Tap to enter amount'}
              </Text>
            </FormSection>

            <FormSection title="Details" hint="What was this spend for?">
              <Pressable style={styles.categoryRow} onPress={() => setCatSheet(true)}>
                <View style={[styles.catIcon, { backgroundColor: catMeta.bg }]}>
                  <MfgIcon name={catMeta.icon} size={22} color={catMeta.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Category</Text>
                  <Text style={styles.categoryValue}>
                    {selectedCategory?.name ?? (loadingCats ? 'Loading…' : 'Choose category')}
                  </Text>
                </View>
                <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.muted} />
              </Pressable>

              <Text style={styles.fieldLbl}>Title</Text>
              <TextInput
                value={title}
                onChangeText={(v) => setTitle(v.slice(0, 100))}
                placeholder="e.g. Diesel for delivery van"
                placeholderTextColor={TRADE_DESK.meta}
                style={styles.input}
              />
              <Text style={styles.counter}>{title.length}/100</Text>
            </FormSection>

            <FormSection title="Payment" hint="How you paid">
              <Text style={styles.fieldLbl}>Paid to (optional)</Text>
              <View style={styles.iconField}>
                <MfgIcon name="person" size={18} color={TRADE_DESK.muted} />
                <TextInput
                  value={vendorName}
                  onChangeText={setVendorName}
                  placeholder="Vendor or payee name"
                  placeholderTextColor={TRADE_DESK.meta}
                  style={styles.iconInput}
                />
              </View>

              <Text style={[styles.fieldLbl, { marginTop: spacing.md }]}>Mode</Text>
              <View style={styles.payGrid}>
                {PAY_MODES.map((m) => {
                  const on = paidVia === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setPaidVia(m.id)}
                      style={[styles.payTile, on && styles.payTileOn]}
                    >
                      <MfgIcon name={m.icon} size={20} color={on ? '#fff' : TRADE_DESK.forest} />
                      <Text style={[styles.payTileText, on && styles.payTileTextOn]}>{m.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </FormSection>

            <FormSection title="Receipt" hint="Optional bill photo">
              {receipt ? (
                <View style={styles.receiptWrap}>
                  <Image source={{ uri: receipt.uri }} style={styles.receiptImg} resizeMode="cover" />
                  <Pressable onPress={() => setReceipt(null)} style={styles.receiptRemove}>
                    <Text style={styles.receiptRemoveText}>Remove photo</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable style={styles.upload} onPress={() => void pickImage()}>
                  <View style={styles.uploadIcon}>
                    <MfgIcon name="document" size={26} color={TRADE_DESK.forest} />
                  </View>
                  <Text style={styles.uploadTitle}>Add bill photo</Text>
                  <Text style={styles.uploadSub}>JPG or PNG · max 5 MB</Text>
                </Pressable>
              )}
            </FormSection>

            <FormSection title="Notes" hint="For approver">
              <TextInput
                value={remarks}
                onChangeText={(v) => setRemarks(v.slice(0, 200))}
                placeholder="Optional context"
                placeholderTextColor={TRADE_DESK.meta}
                multiline
                style={[styles.input, styles.notesInput]}
              />
              <Text style={styles.counter}>{remarks.length}/200</Text>
            </FormSection>
          </ScrollView>
        </TouchableWithoutFeedback>

        <View style={[styles.dock, { paddingBottom: dockPad }]}>
          <View style={styles.dockSummary}>
            <Text style={styles.dockSummaryLbl} numberOfLines={1}>
              {selectedCategory?.name ?? 'Category'} · {title.trim() || 'Add title'}
            </Text>
            <Text style={styles.dockSummaryAmt}>
              {amountValue > 0 ? formatInr(amountValue) : '—'}
            </Text>
          </View>
          <Pressable
            onPress={() => void submit()}
            disabled={!canSubmit || saving}
            style={[styles.dockBtn, (!canSubmit || saving) && styles.dockBtnDisabled]}
          >
            <Text style={styles.dockBtnText}>{saving ? 'Saving…' : 'Save expense'}</Text>
            <MfgIcon name="check" size={20} color="#fff" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <ExpenseCategoryPickerSheet
        visible={catSheet}
        categories={categories}
        selectedId={categoryId}
        onSelect={setCategoryId}
        onClose={() => setCatSheet(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: TRADE_DESK.bg },
  flex: { flex: 1 },
  appBar: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: TRADE_DESK.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.divider,
  },
  appBarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backBtn: {},
  backChevron: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    transform: [{ rotate: '180deg' }],
  },
  appTitle: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  appSub: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  dateChipText: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.forest },
  appMeta: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.meta, marginTop: spacing.sm, lineHeight: 16 },
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  section: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    marginBottom: spacing.sm,
  },
  sectionHead: { marginBottom: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  sectionHint: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  amountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 72,
  },
  rupee: { fontSize: 32, fontWeight: '800', color: 'rgba(255,255,255,0.85)' },
  amountInput: {
    flex: 1,
    fontSize: 40,
    fontWeight: '800',
    color: '#fff',
    paddingVertical: 8,
    paddingHorizontal: 8,
    includeFontPadding: false,
  },
  amountHint: {
    marginTop: spacing.sm,
    fontSize: 13,
    fontWeight: '700',
    color: TRADE_DESK.forest,
    textAlign: 'right',
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surfaceMuted,
    marginBottom: spacing.md,
  },
  catIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  categoryValue: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  fieldLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    fontWeight: '600',
    color: TRADE_DESK.text,
    backgroundColor: TRADE_DESK.bg,
  },
  notesInput: { minHeight: 88, textAlignVertical: 'top' },
  counter: { fontSize: 10, color: TRADE_DESK.meta, textAlign: 'right', marginTop: 4 },
  iconField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: TRADE_DESK.bg,
  },
  iconInput: { flex: 1, paddingVertical: 14, fontSize: 15, fontWeight: '600', color: TRADE_DESK.text },
  payGrid: { flexDirection: 'row', gap: spacing.sm },
  payTile: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.bg,
  },
  payTileOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  payTileText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.text },
  payTileTextOn: { color: '#fff' },
  upload: {
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: 14,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: TRADE_DESK.divider,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  uploadIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadTitle: { marginTop: spacing.sm, fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  uploadSub: { marginTop: 4, fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted },
  receiptWrap: { borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: TRADE_DESK.border },
  receiptImg: { width: '100%', height: 160 },
  receiptRemove: { padding: 12, alignItems: 'center', backgroundColor: TRADE_DESK.surfaceMuted },
  receiptRemoveText: { color: TRADE_DESK.alert, fontWeight: '700' },
  dock: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: TRADE_DESK.forest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    ...Platform.select({
      ios: { shadowColor: '#0D1A12', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.12, shadowRadius: 12 },
      android: { elevation: 8 },
      default: {},
    }),
  },
  dockSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  dockSummaryLbl: { flex: 1, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.82)' },
  dockSummaryAmt: { fontSize: 18, fontWeight: '800', color: '#fff' },
  dockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 14,
    paddingVertical: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  dockBtnDisabled: { opacity: 0.45 },
  dockBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
