import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from './mfg-icons';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { spacing } from '../theme/design-tokens';
import { imageSourceUri } from '../lib/media-url';
import { MPIN_LENGTH } from '../auth/auth-theme';
import { promptBiometric, getBiometricSupport } from '../auth/biometric';
import { MpinDashInput } from '../auth/ui';
import { platformApi } from '../lib/api';

export type StockRequestProductRow = {
  variantId: string;
  productName: string;
  variantName?: string;
  sku?: string | null;
  imageUrl?: string;
  stockQty: number;
  lowStock: boolean;
  category: string;
};

export function formatStockCategory(raw: string): string {
  if (raw === 'All') return 'All';
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function suggestedReorderQty(stockQty: number, threshold: number) {
  return Math.max(threshold - stockQty, 1);
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#1F2A22',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  android: { elevation: 2 },
  default: {},
});

/** Fixed top chrome: back + title + branch, search always visible while catalog scrolls. */
export function StockRequestStickyAppBar({
  branchName,
  search,
  onSearchChange,
  onBack,
  title = 'Request stock',
}: {
  branchName: string;
  search: string;
  onSearchChange: (v: string) => void;
  onBack?: () => void;
  title?: string;
}) {
  return (
    <View style={styles.stickyAppBar}>
      <View style={styles.appBarTop}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={styles.appBarBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <View style={styles.backChevron}>
              <MfgIcon name="chevron-down" size={20} color={TRADE_DESK.text} />
            </View>
          </Pressable>
        ) : (
          <View style={styles.appBarBackPlaceholder} />
        )}
        <Text style={styles.appBarTitle} numberOfLines={1}>{title}</Text>
        {branchName ? (
          <View style={styles.branchChipCompact}>
            <MfgIcon name="business" size={12} color={TRADE_DESK.forest} />
            <Text style={styles.branchChipCompactText} numberOfLines={1}>{branchName}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.appBarSearch}>
        <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder="Search product or SKU"
          placeholderTextColor={TRADE_DESK.meta}
          style={styles.appBarSearchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search catalog"
        />
      </View>
    </View>
  );
}

/** @deprecated Use search inside StockRequestStickyAppBar */
export function StockRequestSearchRow({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (v: string) => void;
}) {
  return (
    <View style={styles.searchRow}>
      <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Product name or SKU"
        placeholderTextColor={TRADE_DESK.meta}
        style={styles.searchInput}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
    </View>
  );
}

export function StockRequestCategoryChips({
  categories,
  active,
  onChange,
}: {
  categories: string[];
  active: string;
  onChange: (c: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipScrollContent}
      style={styles.chipScroll}
    >
      {categories.map((c) => {
        const on = active === c;
        const label = formatStockCategory(c);
        return (
          <Pressable
            key={c}
            onPress={() => onChange(c)}
            style={[styles.chip, on && styles.chipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.chipText, on && styles.chipTextActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function LowStockCarousel({
  items,
  threshold,
  cartQty,
  onAddSuggested,
  onOpenQty,
}: {
  items: StockRequestProductRow[];
  threshold: number;
  cartQty: (variantId: string) => number;
  onAddSuggested: (variantId: string, qty: number) => void;
  onOpenQty?: (item: StockRequestProductRow) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={styles.lowSection}>
      <View style={styles.reorderHead}>
        <View style={styles.reorderHeadLeft}>
          <MfgIcon name="warning" size={16} color={TRADE_DESK.earth} />
          <Text style={styles.reorderTitle}>Priority reorder</Text>
        </View>
        <View style={styles.reorderPill}>
          <Text style={styles.reorderPillText}>{items.length}</Text>
        </View>
      </View>
      <Text style={styles.reorderSub}>Below {threshold} units at branch — quick add suggested qty</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.lowScroll}
      >
        {items.slice(0, 10).map((item) => {
          const inCart = cartQty(item.variantId);
          const suggest = suggestedReorderQty(item.stockQty, threshold);
          const isOut = item.stockQty <= 0;
          const fillPct = threshold > 0 ? Math.min(100, Math.round((item.stockQty / threshold) * 100)) : 0;
          return (
            <Pressable
              key={item.variantId}
              onPress={() => onOpenQty?.(item)}
              style={({ pressed }) => [styles.lowCard, pressed && { opacity: 0.96 }]}
            >
              <View style={styles.lowImage}>
                {imageSourceUri(item.imageUrl) ? (
                  <Image source={{ uri: imageSourceUri(item.imageUrl)! }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                ) : (
                  <MfgIcon name="cube" size={28} color={TRADE_DESK.muted} />
                )}
                {inCart > 0 ? (
                  <View style={styles.cartQtyBadge}>
                    <Text style={styles.cartQtyBadgeLbl}>In cart</Text>
                    <Text style={styles.cartQtyBadgeVal}>{inCart}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.lowName} numberOfLines={2}>{item.productName}</Text>
              {item.variantName ? (
                <Text style={styles.lowVariant} numberOfLines={1}>{item.variantName}</Text>
              ) : null}
              <View style={styles.lowMeter}>
                <View style={[styles.lowMeterFill, { width: `${fillPct}%`, backgroundColor: isOut ? TRADE_DESK.alert : TRADE_DESK.earth }]} />
              </View>
              <Text style={[styles.lowStockLine, isOut && styles.lowStockOut]}>
                {isOut ? 'Out of stock' : `${item.stockQty} at branch`}
              </Text>
              <Pressable
                style={styles.lowAddBtn}
                onPress={() => onAddSuggested(item.variantId, suggest)}
                accessibilityLabel={`Add ${suggest} units to request`}
              >
                <Text style={styles.lowAddBtnText}>Add {suggest}</Text>
              </Pressable>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function StockRequestCatalogHeader({
  count,
  query,
  subtitle,
}: {
  count: number;
  query?: string;
  subtitle?: string;
}) {
  const q = query?.trim();
  return (
    <View style={styles.catalogHeader}>
      <Text style={styles.catalogTitle}>Catalog</Text>
      {subtitle ? <Text style={styles.catalogSubtitle}>{subtitle}</Text> : null}
      <Text style={styles.catalogMeta}>
        {q ? `${count} match${count === 1 ? '' : 'es'}` : `${count} product${count === 1 ? '' : 's'}`}
      </Text>
    </View>
  );
}

export function StockRequestProductCard({
  item,
  threshold,
  requestQty,
  onIncrement,
  onDecrement,
  onLongPress,
  onPress,
  stockLocationLabel = 'at branch',
  cartQtyLabel = 'request',
}: {
  item: StockRequestProductRow;
  threshold: number;
  requestQty: number;
  onIncrement: () => void;
  onDecrement: () => void;
  onLongPress: () => void;
  /** Tap tile (sales-style) — usually same as increment */
  onPress?: () => void;
  /** Shown after stock qty, e.g. "in depot" for child company desk */
  stockLocationLabel?: string;
  cartQtyLabel?: string;
}) {
  const isOut = item.stockQty <= 0;
  const isLow = item.lowStock;
  const inCart = requestQty > 0;
  const fillPct = threshold > 0 ? Math.min(100, Math.round((item.stockQty / threshold) * 100)) : 0;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={({ pressed }) => [
        styles.gridCard,
        inCart && styles.gridCardSelected,
        pressed && { opacity: 0.97, transform: [{ scale: 0.995 }] },
      ]}
      accessibilityHint="Long press to enter quantity"
    >
      <View style={styles.gridImage}>
        {imageSourceUri(item.imageUrl) ? (
          <Image source={{ uri: imageSourceUri(item.imageUrl)! }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={32} color={TRADE_DESK.muted} />
        )}
        {isLow ? (
          <View style={[styles.gridFlag, isOut ? styles.gridFlagOut : styles.gridFlagLow]}>
            <Text style={[styles.gridFlagText, isOut && { color: TRADE_DESK.alert }]}>{isOut ? 'OUT' : 'LOW'}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.gridName} numberOfLines={2}>{item.productName}</Text>
      {item.variantName ? <Text style={styles.gridVariant} numberOfLines={1}>{item.variantName}</Text> : null}
      <View style={styles.gridMeter}>
        <View
          style={[
            styles.gridMeterFill,
            {
              width: `${fillPct}%`,
              backgroundColor: isOut ? TRADE_DESK.alert : isLow ? TRADE_DESK.earth : TRADE_DESK.forestMuted,
            },
          ]}
        />
      </View>
      <Text style={styles.gridStockMeta}>
        <Text style={styles.gridStockNum}>{item.stockQty}</Text>
        <Text style={styles.gridStockLbl}> / {threshold} {stockLocationLabel}</Text>
      </Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={onDecrement}
          style={styles.stepBtn}
          disabled={requestQty <= 0}
          accessibilityLabel="Decrease request quantity"
        >
          <MfgIcon name="minus" size={16} color={requestQty > 0 ? TRADE_DESK.text : TRADE_DESK.meta} />
        </Pressable>
        <View style={styles.stepValWrap}>
          <Text style={styles.stepVal}>{requestQty}</Text>
          {requestQty > 0 ? <Text style={styles.stepValHint}>{cartQtyLabel}</Text> : null}
        </View>
        <Pressable onPress={onIncrement} style={[styles.stepBtn, styles.stepBtnPrimary]} accessibilityLabel="Increase request quantity">
          <MfgIcon name="add" size={16} color="#fff" />
        </Pressable>
      </View>
    </Pressable>
  );
}

export function StockRequestStickyBar({
  itemCount,
  totalUnits,
  saving,
  onSend,
  bottomInset = 0,
  stickySub = 'Ready to send to central warehouse',
  sendLabel = 'Review & send',
}: {
  itemCount: number;
  totalUnits: number;
  saving: boolean;
  onSend: () => void;
  bottomInset?: number;
  stickySub?: string;
  sendLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  if (itemCount <= 0) return null;
  return (
    <View style={[styles.stickyWrap, { paddingBottom: Math.max(insets.bottom, bottomInset, 12) }]}>
      <View style={[styles.stickyBar, cardShadow]}>
        <View style={styles.stickyLeft}>
          <View style={styles.cartIconWrap}>
            <MfgIcon name="truck" size={22} color={TRADE_DESK.forest} />
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{itemCount}</Text>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stickyTitle}>
              {itemCount} line{itemCount === 1 ? '' : 's'} · {totalUnits} units
            </Text>
            <Text style={styles.stickySub}>{stickySub}</Text>
          </View>
        </View>
        <Pressable
          style={({ pressed }) => [styles.sendBtn, pressed && !saving && { opacity: 0.92 }, saving && { opacity: 0.7 }]}
          onPress={onSend}
          disabled={saving}
          accessibilityRole="button"
        >
          <MfgIcon name="archive" size={18} color="#fff" />
          <Text style={styles.sendBtnText}>{saving ? 'Please wait…' : sendLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export type StockRequestReviewLine = {
  variantId: string;
  productName: string;
  variantName?: string;
  quantity: number;
};

export function StockRequestReviewSheet({
  visible,
  lines,
  saving,
  onClose,
  onConfirm,
  onSpeakSummary,
  sheetTitle = 'Review request',
  confirmLabel = 'Send to HQ',
  mpinBiometricPrompt = 'Confirm stock request to HQ',
}: {
  visible: boolean;
  lines: StockRequestReviewLine[];
  saving: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  onSpeakSummary?: () => void;
  sheetTitle?: string;
  confirmLabel?: string;
  mpinBiometricPrompt?: string;
}) {
  const insets = useSafeAreaInsets();
  const totalUnits = lines.reduce((s, l) => s + l.quantity, 0);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [mpinFocusTrigger, setMpinFocusTrigger] = useState(0);

  useEffect(() => {
    if (!visible) {
      setPin('');
      setPinError(null);
      setVerifying(false);
      return;
    }
    void getBiometricSupport().then((s) => setBioAvailable(s.available));
  }, [visible]);

  const onReviewSheetShow = useCallback(() => {
    setMpinFocusTrigger((n) => n + 1);
  }, []);

  const onPinChange = useCallback(
    (next: string) => {
      if (saving || verifying) return;
      setPinError(null);
      setPin(next.replace(/\D/g, '').slice(0, MPIN_LENGTH));
    },
    [saving, verifying],
  );

  const tryBiometricThenMpin = useCallback(async (): Promise<boolean> => {
    if (bioAvailable) {
      const bio = await promptBiometric(mpinBiometricPrompt);
      if (bio.success) return true;
    }
    if (pin.length !== MPIN_LENGTH) {
      setPinError('Enter your MPIN to confirm');
      return false;
    }
    try {
      await platformApi.verifyMpin(pin);
      return true;
    } catch {
      setPinError('Incorrect MPIN');
      setPin('');
      return false;
    }
  }, [bioAvailable, pin, mpinBiometricPrompt]);

  const handleConfirm = async () => {
    if (saving || verifying) return;
    setVerifying(true);
    try {
      const ok = await tryBiometricThenMpin();
      if (!ok) return;
      setPin('');
      setPinError(null);
      await onConfirm();
    } finally {
      setVerifying(false);
    }
  };

  const busy = saving || verifying;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      onShow={onReviewSheetShow}
    >
      <KeyboardAvoidingView
        style={styles.sheetKeyboardRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <Pressable style={styles.sheetBg} onPress={onClose}>
          <Pressable style={[styles.sheetCard, styles.reviewCard]} onPress={(e) => e.stopPropagation()}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.reviewScrollContent}
            >
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>{sheetTitle}</Text>
              <Text style={styles.sheetSub}>
                {lines.length} product{lines.length === 1 ? '' : 's'} · {totalUnits} units. Enter your 4-digit MPIN to
                confirm.
              </Text>
              {onSpeakSummary ? (
                <Pressable style={styles.speakBtn} onPress={onSpeakSummary} accessibilityRole="button">
                  <MfgIcon name="mic" size={18} color={TRADE_DESK.forest} />
                  <Text style={styles.speakBtnText}>Listen — what you are ordering</Text>
                </Pressable>
              ) : null}
              {lines.map((l) => (
                <View key={l.variantId} style={styles.reviewLine}>
                  <Text style={styles.reviewName} numberOfLines={2}>
                    {l.productName}
                    {l.variantName ? ` · ${l.variantName}` : ''}
                  </Text>
                  <Text style={styles.reviewQty}>×{l.quantity}</Text>
                </View>
              ))}
              <View style={styles.mpinBlock}>
                <Text style={styles.mpinLabel}>Your MPIN</Text>
                <MpinDashInput
                  value={pin}
                  onChange={onPinChange}
                  length={MPIN_LENGTH}
                  error={Boolean(pinError)}
                  autoFocus={visible}
                  focusTrigger={mpinFocusTrigger}
                  disabled={busy}
                />
                {pinError ? <Text style={styles.mpinError}>{pinError}</Text> : null}
                {bioAvailable ? (
                  <Pressable
                    onPress={() => void handleConfirm()}
                    disabled={busy}
                    style={styles.bioLinkBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.bioLinkText}>Use fingerprint instead</Text>
                  </Pressable>
                ) : null}
              </View>
            </ScrollView>
            <View style={[styles.reviewSheetFooter, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
              <Pressable
                style={[styles.sheetSave, styles.reviewSheetSave, busy && { opacity: 0.7 }]}
                onPress={() => void handleConfirm()}
                disabled={busy}
              >
                <Text style={styles.sheetSaveText}>
                  {saving ? 'Sending…' : verifying ? 'Checking…' : confirmLabel}
                </Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.sheetCancel} disabled={busy}>
                <Text style={styles.sheetCancelText}>Back to cart</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function StockRequestQtySheet({
  visible,
  title,
  subtitle,
  qty,
  onQty,
  onClose,
  onSave,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  qty: string;
  onQty: (v: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.sheetBg} onPress={onClose}>
        <Pressable style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 24) }]} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
          <Text style={styles.fieldLabel}>Units to request</Text>
          <TextInput
            value={qty}
            onChangeText={onQty}
            keyboardType="number-pad"
            autoFocus
            style={styles.qtyField}
            placeholder="0"
            placeholderTextColor={TRADE_DESK.meta}
          />
          <Text style={styles.hint}>Tip: long-press any catalog card to open this sheet.</Text>
          <Pressable style={styles.sheetSave} onPress={onSave}>
            <Text style={styles.sheetSaveText}>Update cart</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.sheetCancel}>
            <Text style={styles.sheetCancelText}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stickyAppBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
    zIndex: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#1F2A22',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
      default: {},
    }),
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
  appBarBackPlaceholder: { width: 0 },
  backChevron: { transform: [{ rotate: '90deg' }] },
  appBarTitle: { flex: 1, fontSize: 18, fontWeight: '800', letterSpacing: -0.3, color: TRADE_DESK.text },
  branchChipCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 108,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  branchChipCompactText: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.forest, flex: 1 },
  appBarSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
  },
  appBarSearchInput: { flex: 1, paddingVertical: 11, color: TRADE_DESK.text, fontWeight: '600', fontSize: 15 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 14,
    marginBottom: spacing.sm,
    ...cardShadow,
  },
  searchInput: { flex: 1, paddingVertical: 14, color: TRADE_DESK.text, fontWeight: '600', fontSize: 15 },
  chipScroll: { marginBottom: spacing.md, marginHorizontal: -spacing.lg },
  chipScrollContent: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  chipActive: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forestMuted },
  chipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  chipTextActive: { color: TRADE_DESK.forest },
  lowSection: { marginBottom: spacing.lg, marginTop: spacing.xs },
  reorderHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  reorderHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reorderTitle: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  reorderPill: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  reorderPillText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.forest },
  reorderSub: { fontSize: 12, fontWeight: '500', color: TRADE_DESK.muted, marginBottom: spacing.sm, lineHeight: 17 },
  lowScroll: { gap: spacing.sm, paddingBottom: 4, paddingRight: spacing.lg, marginHorizontal: -spacing.lg, paddingLeft: spacing.lg },
  lowCard: {
    width: 152,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    padding: spacing.sm,
    ...cardShadow,
  },
  lowImage: {
    height: 76,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 8,
  },
  cartQtyBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: 'center',
  },
  cartQtyBadgeLbl: { fontSize: 8, fontWeight: '700', color: 'rgba(255,255,255,0.85)', letterSpacing: 0.2 },
  cartQtyBadgeVal: { fontSize: 12, fontWeight: '800', color: '#fff' },
  lowName: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.text, lineHeight: 16 },
  lowVariant: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  lowMeter: {
    height: 4,
    borderRadius: 2,
    backgroundColor: TRADE_DESK.divider,
    marginTop: 8,
    overflow: 'hidden',
  },
  lowMeterFill: { height: '100%', borderRadius: 2 },
  lowStockLine: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.earth, marginTop: 6 },
  lowStockOut: { color: TRADE_DESK.alert },
  lowAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 10,
    paddingVertical: 8,
  },
  lowAddBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  catalogHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  catalogTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  catalogSubtitle: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4, lineHeight: 17 },
  catalogMeta: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted },
  gridCard: {
    flex: 1,
    width: '100%',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    padding: spacing.sm,
    marginBottom: spacing.md,
    ...cardShadow,
  },
  gridCardSelected: {
    borderColor: TRADE_DESK.forestMuted,
    backgroundColor: '#FAFCF8',
  },
  gridImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 8,
  },
  gridFlag: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  gridFlagLow: { backgroundColor: '#FBF6EC' },
  gridFlagOut: { backgroundColor: '#FFEBEE' },
  gridFlagText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.3, color: TRADE_DESK.earth },
  gridName: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text, lineHeight: 17 },
  gridVariant: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2, fontWeight: '500' },
  gridMeter: {
    height: 5,
    borderRadius: 3,
    backgroundColor: TRADE_DESK.divider,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  gridMeterFill: { height: '100%', borderRadius: 3 },
  gridStockMeta: { marginTop: 6 },
  gridStockNum: { fontWeight: '800', fontSize: 13, color: TRADE_DESK.text },
  gridStockLbl: { fontWeight: '500', fontSize: 11, color: TRADE_DESK.muted },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
  },
  stepBtnPrimary: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  stepValWrap: { alignItems: 'center', minWidth: 40 },
  stepVal: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  stepValHint: { fontSize: 9, fontWeight: '700', color: TRADE_DESK.forest, marginTop: 1, letterSpacing: 0.2 },
  stickyWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
  },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  stickyLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  cartIconWrap: { position: 'relative' },
  cartBadge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 999,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cartBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  stickyTitle: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  stickySub: { fontSize: 11, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 2 },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TRADE_DESK.forest,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    ...Platform.select({
      ios: { shadowColor: TRADE_DESK.forestDeep, shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
      android: { elevation: 2 },
      default: {},
    }),
  },
  sendBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(31,42,34,0.45)', justifyContent: 'flex-end' },
  sheetCard: {
    backgroundColor: TRADE_DESK.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.lg,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: TRADE_DESK.divider,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  sheetSub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 4, fontWeight: '500' },
  fieldLabel: { marginTop: spacing.lg, fontSize: 12, fontWeight: '700', color: TRADE_DESK.textSecondary },
  qtyField: {
    marginTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    borderRadius: 14,
    padding: 16,
    fontSize: 24,
    fontWeight: '800',
    color: TRADE_DESK.text,
    textAlign: 'center',
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  hint: { fontSize: 11, color: TRADE_DESK.meta, marginTop: 10, textAlign: 'center', lineHeight: 16 },
  sheetSave: {
    marginTop: spacing.lg,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  sheetSaveText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  sheetCancel: { marginTop: spacing.md, alignItems: 'center', paddingVertical: 8 },
  sheetCancelText: { color: TRADE_DESK.muted, fontWeight: '700', fontSize: 15 },
  sheetKeyboardRoot: { flex: 1 },
  reviewCard: { maxHeight: '92%', paddingBottom: 0, paddingHorizontal: 0, paddingTop: 0 },
  reviewScrollContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  reviewSheetFooter: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  reviewSheetSave: { marginTop: 0 },
  mpinBlock: { marginTop: spacing.lg },
  bioLinkBtn: { alignItems: 'center', paddingVertical: spacing.sm, marginTop: spacing.xs },
  bioLinkText: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.forest },
  mpinLabel: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 8, textAlign: 'center' },
  mpinError: { fontSize: 13, fontWeight: '600', color: '#b91c1c', textAlign: 'center', marginTop: 6 },
  reviewLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
  },
  reviewName: { flex: 1, fontSize: 14, fontWeight: '600', color: TRADE_DESK.text },
  reviewQty: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.forest },
  speakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    padding: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  speakBtnText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest },
});
