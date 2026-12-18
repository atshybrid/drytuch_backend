import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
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
import { UpiCashfreeCollectView } from '../../features/payment-collect/UpiCashfreeCollectView';
import { useUpiDynamicQrEnabled } from '../../hooks/use-upi-dynamic-qr-enabled';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr } from '../../lib/format';
import type { MyRetailDiscountCoupon } from '../../hooks/use-my-retail-discount-coupons';
import type {
  CartLine,
  CatalogProduct,
  OutletLotOption,
  PaymentMode,
  SaleStep,
} from '../../screens/manufacturing/sales/sale-types';
import { formatLotNumberTitle, resolveLotCode } from '../../lib/stock-lot-labels';
import { RetailCouponSelect } from './retail-coupon-select';
import { ManagerBottomSheet } from './branch-manager-dashboard';
import { spacing } from '../../theme/design-tokens';
import {
  autoFillSplitOnBlur,
  autoFillSplitOnChange,
  SPLIT_PAY_TOLERANCE,
  splitPaymentsMatchTotal,
  splitSumFromFields,
  type SplitPayField,
} from '../../screens/manufacturing/sales/split-payment-utils';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { MfgIcon, type MfgIconName } from '../mfg-icons';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

/** Compact top chrome: search-only on items; back + title on review/payment. */
export function SaleStepChrome({
  step,
  onBack,
  search,
  onSearchChange,
  onScanPress,
}: {
  step: SaleStep;
  onBack?: () => void;
  search?: string;
  onSearchChange?: (v: string) => void;
  onScanPress?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const isItems = step === 'items';
  const title = step === 'review' ? 'Review bill' : step === 'payment' ? 'Payment' : '';

  if (isItems && onSearchChange) {
    return (
      <View style={[styles.chrome, styles.chromeItems, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.chromeItemsRow}>
          {onBack ? (
            <Pressable onPress={onBack} style={styles.chromeBack} hitSlop={10} accessibilityLabel="Go back">
              <View style={styles.backChevronLeft}>
                <MfgIcon name="chevron-right" size={22} color={TRADE_DESK.text} />
              </View>
            </Pressable>
          ) : null}
          <View style={[styles.chromeSearch, styles.chromeSearchFull]}>
            <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
            <TextInput
              value={search ?? ''}
              onChangeText={onSearchChange}
              placeholder="Name, SKU or barcode"
              placeholderTextColor={TRADE_DESK.meta}
              style={styles.chromeSearchInput}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            {onScanPress ? (
              <Pressable onPress={onScanPress} hitSlop={8} accessibilityLabel="Scan barcode">
                <MfgIcon name="scan" size={22} color={TRADE_DESK.forest} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.chrome, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.chromeRow}>
        {onBack ? (
          <Pressable onPress={onBack} style={styles.chromeBack} hitSlop={10} accessibilityLabel="Go back">
            <View style={styles.backChevronLeft}>
              <MfgIcon name="chevron-right" size={22} color={TRADE_DESK.text} />
            </View>
          </Pressable>
        ) : (
          <View style={styles.chromeBackPlaceholder} />
        )}
        <Text style={styles.chromeTitle}>{title}</Text>
        <View style={styles.chromeBackPlaceholder} />
      </View>
    </View>
  );
}

/** @deprecated Use SaleStepChrome */
export function SaleFlowAppBar(props: { step: SaleStep; onBack?: () => void }) {
  return <SaleStepChrome {...props} />;
}

export function SaleProductSearchBar() {
  return null;
}

export function SaleProductGridCard({
  product,
  qty,
  lowStockThreshold,
  onAdd,
  onRemove,
  onLongPress,
  isFavorite,
  onToggleFavorite,
}: {
  product: CatalogProduct;
  qty: number;
  lowStockThreshold: number;
  onAdd: () => void;
  onRemove: () => void;
  onLongPress: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const factoryStock = product.factoryStock ?? 0;
  const out = product.stock <= 0;
  const selected = qty > 0;
  const atMax = qty >= product.stock;
  const lowStock = !out && product.stock < lowStockThreshold;

  return (
    <View style={styles.gridCell}>
      <Pressable
        onPress={onAdd}
        onLongPress={out ? undefined : onLongPress}
        disabled={out}
        style={({ pressed }) => [
          styles.gridCard,
          selected && styles.gridCardSelected,
          out && styles.gridCardOut,
          pressed && !out && { opacity: 0.97 },
        ]}
      >
        <View style={styles.gridImage}>
          {product.imageUrl ? (
            <Image source={{ uri: product.imageUrl }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          ) : (
            <MfgIcon name="cube" size={32} color={TRADE_DESK.muted} />
          )}
          {out ? (
            <View style={[styles.flag, styles.flagOut]}>
              <Text style={[styles.flagText, { color: TRADE_DESK.alert }]}>
                {factoryStock > 0 ? `PLANT ${factoryStock}` : 'OUT'}
              </Text>
            </View>
          ) : lowStock ? (
            <View style={[styles.flag, styles.flagLow]}>
              <Text style={styles.flagText}>Low</Text>
            </View>
          ) : null}
          {onToggleFavorite ? (
            <Pressable
              onPress={onToggleFavorite}
              hitSlop={8}
              style={styles.favBtn}
              accessibilityRole="button"
              accessibilityLabel={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
            >
              <MfgIcon
                name={isFavorite ? 'star' : 'star-outline'}
                size={20}
                color={isFavorite ? TRADE_DESK.earth : TRADE_DESK.muted}
              />
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.gridName} numberOfLines={2}>{product.name}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.gridPrice}>{formatInr(product.rate)}</Text>
          {product.mrp && product.mrp > product.rate ? (
            <Text style={styles.gridMrp}>{formatInr(product.mrp)}</Text>
          ) : null}
        </View>
        <Text
          style={[
            styles.gridStock,
            out && styles.gridStockOut,
            lowStock && !out && styles.gridStockLow,
          ]}
          numberOfLines={1}
        >
          {out
            ? factoryStock > 0
              ? `0 counter · ${factoryStock} plant`
              : 'Out of stock'
            : `Stock ${product.stock}`}
        </Text>
        {selected ? (
          <View style={styles.qtyBar}>
            <Pressable onPress={onRemove} hitSlop={8} style={styles.qtyBtn}>
              <MfgIcon name="minus" size={16} color="#fff" />
            </Pressable>
            <Text style={styles.qtyVal}>{qty}</Text>
            <Pressable onPress={atMax ? undefined : onAdd} disabled={atMax} style={[styles.qtyBtn, atMax && { opacity: 0.4 }]}>
              <MfgIcon name="add" size={16} color="#fff" />
            </Pressable>
          </View>
        ) : !out ? (
          <Pressable onPress={onAdd} style={styles.addOutline}>
            <MfgIcon name="add" size={16} color={TRADE_DESK.forest} />
            <Text style={styles.addOutlineText}>Add</Text>
          </Pressable>
        ) : null}
      </Pressable>
    </View>
  );
}

/** Horizontal shortcuts — top sellers / favourites (in-stock only). */
export function SaleFavouritesQuickRow({
  products,
  onPress,
  title = 'Top sellers',
}: {
  products: CatalogProduct[];
  onPress: (product: CatalogProduct) => void;
  title?: string;
}) {
  if (!products.length) return null;
  return (
    <View style={styles.favQuickWrap}>
      <Text style={styles.favQuickLabel}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.favQuickScroll}
      >
        {products.map((p) => (
          <Pressable
            key={p.variantId}
            onPress={() => onPress(p)}
            style={({ pressed }) => [styles.favQuickChip, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
            accessibilityLabel={`Add ${p.name}`}
          >
            <MfgIcon name={title === 'Favourites' ? 'star' : 'trending'} size={14} color={TRADE_DESK.earth} />
            <Text style={styles.favQuickChipText} numberOfLines={1}>
              {p.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function SaleCartFooter({
  itemCount,
  total,
  label,
  hint,
  onPress,
  disabled,
  immersive,
}: {
  itemCount: number;
  total: number;
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
  /** True when bottom tab bar is hidden (manager POS tab). */
  immersive?: boolean;
}) {
  const insets = useSafeAreaInsets();
  if (!itemCount) return null;
  const bottomPad = immersive ? Math.max(insets.bottom, 10) : Math.max(insets.bottom, 6) + 52;
  return (
    <View style={[styles.cartDockWrap, { paddingBottom: bottomPad }]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${formatInr(total)}`}
        style={({ pressed }) => [
          styles.cartDockInner,
          pressed && !disabled && { opacity: 0.96 },
          disabled && { opacity: 0.5 },
        ]}
      >
        <View style={styles.cartDockRow}>
          <View style={styles.cartDockLeft}>
            <View style={styles.cartDockCount}>
              <Text style={styles.cartDockCountText}>{itemCount}</Text>
            </View>
            <View style={styles.cartDockTotals}>
              <Text style={styles.cartDockTotal}>{formatInr(total)}</Text>
              <Text style={styles.cartDockHint}>{hint ?? `${itemCount} item${itemCount === 1 ? '' : 's'}`}</Text>
            </View>
          </View>
          <View style={styles.cartDockAction}>
            <Text style={styles.cartDockActionText}>{label}</Text>
            <MfgIcon name="chevron-right" size={20} color="#fff" />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

export function SaleOutletLotPicker({
  visible,
  productName,
  lots,
  title = 'Select batch number',
  onClose,
  onSelect,
}: {
  visible: boolean;
  productName: string;
  lots: OutletLotOption[];
  title?: string;
  onClose: () => void;
  onSelect: (lot: OutletLotOption) => void;
}) {
  return (
    <ManagerBottomSheet
      visible={visible}
      title={title}
      subtitle={productName}
      onClose={onClose}
    >
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm, paddingTop: spacing.sm }}>
        {lots.map((lot) => {
          const sub = formatLotExpirySubtitle(resolveLotCode(lot.batchNo, lot.lotNo), lot.expiryDate, lot.quantityRemaining);
          return (
            <Pressable
              key={lot.productionBatchId}
              onPress={() => onSelect(lot)}
              style={[styles.lotPickRow, cardShadow]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.lotPickTitle}>{formatLotNumberTitle(lot.batchNo, lot.lotNo)}</Text>
                {sub ? <Text style={styles.lotPickSub}>{sub}</Text> : null}
              </View>
              <Text style={styles.lotPickQty}>{lot.quantityRemaining} pcs</Text>
            </Pressable>
          );
        })}
      </View>
    </ManagerBottomSheet>
  );
}

export type CustomerSheetPhase = 'mobile' | 'new-name' | 'found';

export function SaleCustomerBottomSheet({
  visible,
  onClose,
  mobile,
  onMobileChange,
  lookupLoading,
  foundName,
  newName,
  onNewNameChange,
  onWalkIn,
  onSaveNew,
  onContinueFound,
  phase,
}: {
  visible: boolean;
  onClose: () => void;
  mobile: string;
  onMobileChange: (v: string) => void;
  lookupLoading: boolean;
  foundName?: string;
  newName: string;
  onNewNameChange: (v: string) => void;
  onWalkIn: () => void;
  onSaveNew: () => void;
  onContinueFound: () => void;
  phase: CustomerSheetPhase;
}) {
  const digits = mobile.replace(/\D/g, '').length;
  return (
    <ManagerBottomSheet visible={visible} title="Customer" subtitle="Walk-in or mobile" onClose={onClose}>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }}>
        <Pressable onPress={onWalkIn} style={styles.walkInBtn}>
          <MfgIcon name="person" size={20} color={TRADE_DESK.forest} />
          <Text style={styles.walkInBtnText}>Walk-in customer</Text>
        </Pressable>
        <Text style={styles.sheetLabel}>Mobile number</Text>
        <View style={styles.mobileField}>
          <TextInput
            value={mobile}
            onChangeText={onMobileChange}
            keyboardType="phone-pad"
            maxLength={10}
            placeholder="10-digit mobile"
            placeholderTextColor={TRADE_DESK.meta}
            style={styles.mobileInput}
          />
          {digits > 0 && digits < 10 ? (
            <Text style={styles.mobileHint}>{10 - digits} more digit{10 - digits === 1 ? '' : 's'}</Text>
          ) : null}
        </View>
        {lookupLoading ? (
          <Text style={styles.lookupMsg}>Searching customer…</Text>
        ) : null}
        {phase === 'found' && foundName ? (
          <View style={styles.foundCard}>
            <MfgIcon name="check" size={22} color={TRADE_DESK.positive} />
            <View style={{ flex: 1 }}>
              <Text style={styles.foundName}>{foundName}</Text>
              <Text style={styles.foundSub}>Existing customer</Text>
            </View>
            <Pressable onPress={onContinueFound} style={styles.foundContinue}>
              <Text style={styles.foundContinueText}>Continue</Text>
            </Pressable>
          </View>
        ) : null}
        {phase === 'new-name' ? (
          <View style={styles.newNameBlock}>
            <Text style={styles.sheetLabel}>New customer name</Text>
            <TextInput
              value={newName}
              onChangeText={onNewNameChange}
              placeholder="Full name"
              placeholderTextColor={TRADE_DESK.meta}
              style={styles.nameInput}
            />
            <Pressable onPress={onSaveNew} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Save & continue</Text>
            </Pressable>
          </View>
        ) : null}
        {phase === 'mobile' && digits < 10 && !lookupLoading ? (
          <Text style={styles.lookupMsg}>We&apos;ll look up or register when you enter 10 digits.</Text>
        ) : null}
      </View>
    </ManagerBottomSheet>
  );
}

export function SaleReviewPanel({
  customerLabel,
  cart,
  couponApplying,
  couponError,
  couponApplied,
  couponAppliedLabel,
  myCoupons,
  onSelectMyCoupon,
  onClearCoupon,
  staffDiscountRequiresCustomer,
  subtotal,
  tax,
  discount,
  grandTotal,
  onContinue,
  onChangeCustomer,
  immersive,
}: {
  customerLabel: string;
  cart: CartLine[];
  couponApplying?: boolean;
  couponError?: string;
  couponApplied?: boolean;
  couponAppliedLabel?: string;
  myCoupons?: MyRetailDiscountCoupon[];
  onSelectMyCoupon?: (code: string) => void;
  onClearCoupon?: () => void;
  staffDiscountRequiresCustomer?: boolean;
  subtotal: number;
  tax: number;
  discount: number;
  grandTotal: number;
  onContinue: () => void;
  onChangeCustomer?: () => void;
  immersive?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const dockPad = immersive ? Math.max(insets.bottom, 10) : Math.max(insets.bottom, 8) + 52;

  return (
    <View style={styles.flowBody}>
      <ScrollView
        style={styles.flowScroll}
        contentContainerStyle={[styles.flowScrollContent, { paddingBottom: spacing.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.card, cardShadow]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardEyebrow}>CUSTOMER</Text>
              <Text style={styles.cardTitle}>{customerLabel}</Text>
            </View>
            {onChangeCustomer ? (
              <Pressable onPress={onChangeCustomer} hitSlop={8}>
                <Text style={{ color: TRADE_DESK.forest, fontWeight: '800', fontSize: 14 }}>Change</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <Text style={styles.sectionTitle}>Line items</Text>
        {cart.map((l) => {
          const lotLine = formatLotExpirySubtitle(l.batchNo ?? l.lotNo, l.expiryDate);
          return (
          <View key={`${l.variantId}-${l.productionBatchId ?? l.lotNo ?? 'x'}`} style={styles.lineRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lineName} numberOfLines={2}>{l.name}</Text>
              {lotLine ? <Text style={styles.lineLot}>{lotLine}</Text> : null}
              <Text style={styles.lineMeta}>Qty {l.qty} · {formatInr(l.rate)} each</Text>
            </View>
            <Text style={styles.lineAmt}>{formatInr(l.qty * l.rate)}</Text>
          </View>
          );
        })}
        <View style={[styles.card, cardShadow, { marginTop: spacing.md }]}>
          <Text style={styles.sectionTitle}>HQ discount code</Text>
          <Text style={styles.cardSub}>
            {couponApplied
              ? `${couponAppliedLabel ?? 'Coupon'} on bill total`
              : 'Tap a staff or customer coupon below'}
          </Text>
          <RetailCouponSelect
            coupons={myCoupons ?? []}
            applied={Boolean(couponApplied)}
            appliedLabel={couponAppliedLabel}
            applying={couponApplying}
            error={couponError}
            staffDiscountRequiresCustomer={staffDiscountRequiresCustomer}
            onSelect={(code) => onSelectMyCoupon?.(code)}
            onClear={() => onClearCoupon?.()}
          />
        </View>
        <View style={[styles.totalsCard, cardShadow]}>
          <TotalRow label="Subtotal" value={formatInr(subtotal)} />
          <TotalRow label="GST" value={formatInr(tax)} />
          {discount > 0 ? <TotalRow label="Discount" value={`−${formatInr(discount)}`} accent /> : null}
          <View style={styles.totalDivider} />
          <TotalRow label="Total" value={formatInr(grandTotal)} large />
        </View>
      </ScrollView>
      <View style={[styles.paymentDock, { paddingBottom: dockPad }]}>
        <Pressable onPress={onContinue} style={styles.paymentDockBtn}>
          <Text style={styles.paymentDockBtnText}>Continue to payment</Text>
          <MfgIcon name="chevron-right" size={20} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function TotalRow({ label, value, large, accent }: { label: string; value: string; large?: boolean; accent?: boolean }) {
  return (
    <View style={styles.totalRow}>
      <Text style={[styles.totalLabel, large && styles.totalLabelLarge]}>{label}</Text>
      <Text style={[styles.totalValue, large && styles.totalValueLarge, accent && { color: TRADE_DESK.forest }]}>{value}</Text>
    </View>
  );
}

export function SalePaymentPanel({
  grandTotal,
  mode,
  onModeChange,
  transactionRef,
  onTransactionRef,
  splitPay,
  onSplitPayChange,
  splitCash,
  splitUpi,
  splitCard,
  onSplitCashChange,
  onSplitUpiChange,
  onSplitCardChange,
  saving,
  onComplete,
  immersive,
  printerReady,
  onPrinterSettings,
  upiVpa,
  upiPayeeName,
  branchLabel,
  retailBranchId,
  customerMobile,
  customerName,
  upiDynamicQrEnabled = true,
  upiPaymentLinkEnabled = false,
  razorpayCheckoutEnabled = false,
  onCreatePendingUpiBill,
}: {
  grandTotal: number;
  mode: PaymentMode;
  onModeChange: (m: PaymentMode) => void;
  transactionRef: string;
  onTransactionRef: (v: string) => void;
  splitPay: boolean;
  onSplitPayChange: (v: boolean) => void;
  splitCash: string;
  splitUpi: string;
  splitCard: string;
  onSplitCashChange: (v: string) => void;
  onSplitUpiChange: (v: string) => void;
  onSplitCardChange: (v: string) => void;
  saving: boolean;
  onComplete: (upiCollect?: import('../../features/payment-collect/UpiCashfreeCollectView').UpiCollectResult) => void;
  immersive?: boolean;
  retailBranchId?: string;
  customerMobile?: string;
  customerName?: string;
  printerReady?: boolean;
  onPrinterSettings?: () => void;
  /** Branch treasury bank `upiId`, else company Invoice settings `bankUpi`. */
  upiVpa?: string | null;
  upiPayeeName?: string;
  /** Branch name shown on QR note — helps staff confirm correct outlet. */
  branchLabel?: string;
  /** Company setting: Cashfree dynamic QR vs manual UPI only. */
  upiDynamicQrEnabled?: boolean;
  /** Cashfree payment link + webhook (single UPI only). */
  upiPaymentLinkEnabled?: boolean;
  /** Razorpay Standard Checkout / counter QR — skip Cashfree payment-link bills. */
  razorpayCheckoutEnabled?: boolean;
  onCreatePendingUpiBill?: () => Promise<{ billId: string } | null>;
}) {
  const desk = useUpiDynamicQrEnabled();
  const razorpayOn = razorpayCheckoutEnabled || desk.razorpayCheckoutEnabled;
  const insets = useSafeAreaInsets();
  const [splitSheetOpen, setSplitSheetOpen] = useState(false);
  const [upiCollectOpen, setUpiCollectOpen] = useState(false);
  const [pendingUpiBillId, setPendingUpiBillId] = useState<string | null>(null);
  const [upiBillPreparing, setUpiBillPreparing] = useState(false);
  const [upiMediaPickerOpen, setUpiMediaPickerOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvt, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvt, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const tabBarPad = immersive ? 0 : 56;
  const dockPad = keyboardVisible
    ? Math.max(insets.bottom, 8)
    : Math.max(insets.bottom, 12) + tabBarPad;
  const modes: Array<{ id: PaymentMode; label: string; icon: MfgIconName }> = [
    { id: 'CASH', label: 'Cash', icon: 'cash' },
    { id: 'UPI', label: 'UPI', icon: 'wallet' },
    { id: 'BANK', label: 'Card', icon: 'card' },
  ];
  const needsRef = !splitPay && mode === 'BANK';
  const billTotal = Math.round(grandTotal * 100) / 100;
  const splitSum = splitSumFromFields(splitCash, splitUpi, splitCard);
  const splitRows = [
    { amount: Number(splitCash || 0) },
    { amount: Number(splitUpi || 0) },
    { amount: Number(splitCard || 0) },
  ].filter((r) => r.amount > 0);
  const splitOk =
    splitRows.length >= 2 && splitPaymentsMatchTotal(splitRows, billTotal, SPLIT_PAY_TOLERANCE);
  const splitRemaining = Math.max(0, Math.round((billTotal - splitSum) * 100) / 100);
  const splitUpiAmount = Math.round(Number(splitUpi || 0) * 100) / 100;
  const upiCollectAmount =
    splitPay && splitUpiAmount > 0 ? splitUpiAmount : billTotal;
  const needsUpiCollect =
    Boolean(retailBranchId) &&
    ((!splitPay && mode === 'UPI') || (splitPay && splitUpiAmount > 0));

  const preferUpiPaymentLink =
    !desk.loading &&
    !razorpayOn &&
    (upiPaymentLinkEnabled || desk.upiPaymentLinkEnabled) &&
    !splitPay &&
    mode === 'UPI';
  const showRazorpayQr = razorpayOn;
  const useUpiPaymentLink = preferUpiPaymentLink && Boolean(onCreatePendingUpiBill);

  const openUpiCollect = () => {
    if (preferUpiPaymentLink) {
      if (!onCreatePendingUpiBill) {
        Alert.alert(
          'Payment link',
          'Payment link is enabled for your company but this screen cannot start a pending bill. Update the app or use manual UPI proof.',
        );
        return;
      }
      setUpiBillPreparing(true);
      void onCreatePendingUpiBill()
        .then((r) => {
          if (r?.billId) {
            setPendingUpiBillId(r.billId);
            setUpiCollectOpen(true);
            return;
          }
          Alert.alert(
            'UPI not ready',
            'Could not start payment on the server. Check network and try again.',
          );
        })
        .finally(() => setUpiBillPreparing(false));
      return;
    }
    if (showRazorpayQr && onCreatePendingUpiBill) {
      setUpiBillPreparing(true);
      void onCreatePendingUpiBill()
        .then((r) => {
          if (r?.billId) {
            setPendingUpiBillId(r.billId);
            setUpiCollectOpen(true);
            return;
          }
          Alert.alert(
            'UPI not ready',
            'Could not save pending bill before Razorpay QR. Check network and try again.',
          );
        })
        .finally(() => setUpiBillPreparing(false));
      return;
    }
    setPendingUpiBillId(null);
    setUpiCollectOpen(true);
  };

  const applySplitFields = (fields: { cash: string; upi: string; card: string }) => {
    onSplitCashChange(fields.cash);
    onSplitUpiChange(fields.upi);
    onSplitCardChange(fields.card);
  };

  const handleSplitChange = (field: SplitPayField, text: string) => {
    const sanitized = text.replace(/[^\d.]/g, '');
    const next = autoFillSplitOnChange(billTotal, splitCash, splitUpi, splitCard, field, sanitized);
    applySplitFields(next);
  };

  const handleSplitBlur = (field: SplitPayField) => {
    const next = autoFillSplitOnBlur(billTotal, splitCash, splitUpi, splitCard, field);
    applySplitFields(next);
  };

  const fillSplitBalance = (field: SplitPayField) => {
    const next = autoFillSplitOnBlur(billTotal, splitCash, splitUpi, splitCard, field);
    applySplitFields(next);
  };

  const scrollBottomPad = keyboardVisible ? spacing.xl + 72 : spacing.xl;

  const splitSummary = splitPay
    ? [
        Number(splitCash) > 0 ? `Cash ${formatInr(Number(splitCash))}` : '',
        Number(splitUpi) > 0 ? `UPI ${formatInr(Number(splitUpi))}` : '',
        Number(splitCard) > 0 ? `Card ${formatInr(Number(splitCard))}` : '',
      ]
        .filter(Boolean)
        .join(' + ')
    : '';

  const confirmSplitSheet = () => {
    if (!splitOk) return;
    onSplitPayChange(true);
    setSplitSheetOpen(false);
  };

  const useSinglePayment = () => {
    onSplitPayChange(false);
    onSplitCashChange('');
    onSplitUpiChange('');
    onSplitCardChange('');
    setSplitSheetOpen(false);
  };

  return (
    <KeyboardAvoidingView
      style={styles.flowBody}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView
        style={styles.flowScroll}
        contentContainerStyle={[styles.flowScrollContent, { paddingBottom: scrollBottomPad }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.payAmountStrip}>
          <Text style={styles.payAmountLbl}>Collect now</Text>
          <Text style={styles.payAmountValue}>{formatInr(billTotal)}</Text>
        </View>
        <Pressable
          onPress={onPrinterSettings}
          disabled={!onPrinterSettings}
          style={[styles.printerStatusRow, printerReady ? styles.printerStatusOn : styles.printerStatusOff]}
        >
          <MfgIcon name="printer" size={18} color={printerReady ? TRADE_DESK.forest : TRADE_DESK.muted} />
          <Text style={[styles.printerStatusText, printerReady && { color: TRADE_DESK.forest }]}>
            {printerReady ? 'Printer connected — receipt will print' : 'No printer — bill saves without print'}
          </Text>
          {onPrinterSettings ? <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} /> : null}
        </Pressable>
        <Pressable
          onPress={() => setSplitSheetOpen(true)}
          style={[styles.splitEntryRow, splitPay && styles.splitEntryRowOn]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.splitToggleText, splitPay && styles.splitToggleTextOn]}>Split payment</Text>
            <Text style={styles.splitToggleHint}>
              {splitPay && splitSummary ? splitSummary : 'Cash + UPI + card — tap to set amounts'}
            </Text>
          </View>
          <MfgIcon name="chevron-right" size={22} color={TRADE_DESK.muted} />
        </Pressable>
        {!splitPay ? (
          <>
        <Text style={styles.sectionTitle}>How are they paying?</Text>
        <View style={styles.payModes}>
          {modes.map((m) => {
            const on = mode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => onModeChange(m.id)}
                style={[styles.payMode, on && styles.payModeOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <View style={[styles.payModeIconWrap, on && styles.payModeIconWrapOn]}>
                  <MfgIcon name={m.icon} size={28} color={on ? TRADE_DESK.forest : TRADE_DESK.muted} />
                </View>
                <Text style={[styles.payModeLbl, on && styles.payModeLblOn]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
          </>
        ) : null}
        {mode === 'UPI' && !splitPay ? (
          <View style={[styles.card, cardShadow, styles.upiQrCard]}>
            <Text style={styles.upiQrTitle}>
              {showRazorpayQr
                ? 'Razorpay UPI QR'
                : upiDynamicQrEnabled
                  ? 'Cashfree UPI QR'
                  : 'Manual UPI'}
            </Text>
            <Text style={styles.upiQrHint}>
              {showRazorpayQr
                ? 'Tap Complete below to show Razorpay QR. Customer scans with GPay / PhonePe / any UPI app.'
                : upiDynamicQrEnabled
                  ? 'Tap Complete below for Cashfree QR. If QR fails, attach the customer UPI success screenshot on the next screen.'
                  : 'Tap Complete below — customer pays on UPI, then attach their success screenshot to finish the bill.'}
            </Text>
          </View>
        ) : null}
        {splitPay && splitUpiAmount > 0 ? (
          <View style={[styles.card, cardShadow, styles.upiQrCard]}>
            <Text style={styles.upiQrTitle}>Split includes UPI {formatInr(splitUpiAmount)}</Text>
            <Text style={styles.upiQrHint}>
              Tap Complete below to collect the UPI part
              {showRazorpayQr
                ? ' with Razorpay QR'
                : upiDynamicQrEnabled
                  ? ' with Cashfree QR'
                  : ' with payment screenshot'}
              .
              Cash {formatInr(Number(splitCash || 0))} is recorded on the same bill.
            </Text>
          </View>
        ) : null}
        {needsRef ? (
          <View style={[styles.card, cardShadow, { marginTop: spacing.lg }]}>
            <Text style={styles.sheetLabel}>
              {splitPay || mode === 'UPI'
                ? 'UPI reference / UTR (optional)'
                : 'Card reference (optional)'}
            </Text>
            <TextInput
              value={transactionRef}
              onChangeText={onTransactionRef}
              style={styles.nameInput}
              placeholder="Add if customer shared UTR / slip no."
              placeholderTextColor={TRADE_DESK.meta}
            />
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.paymentDock, { paddingBottom: dockPad }]}>
        <Pressable
          onPress={() => {
            if (needsUpiCollect) {
              openUpiCollect();
              return;
            }
            onComplete();
          }}
          disabled={saving || upiBillPreparing || (splitPay && !splitOk)}
          style={[
            styles.paymentDockBtn,
            (saving || (splitPay && !splitOk)) && styles.paymentDockBtnDisabled,
          ]}
        >
          <MfgIcon name={printerReady ? 'printer' : 'receipt'} size={22} color="#fff" />
          <Text style={styles.paymentDockBtnText}>
            {saving || upiBillPreparing
              ? 'Processing…'
              : needsUpiCollect && splitPay
                ? `Collect UPI · ${formatInr(upiCollectAmount)}`
                : needsUpiCollect && (showRazorpayQr || useUpiPaymentLink || upiDynamicQrEnabled)
                  ? `Show UPI QR · ${formatInr(billTotal)}`
                  : needsUpiCollect
                    ? `Complete UPI · ${formatInr(billTotal)}`
                    : printerReady
                      ? 'Complete & print bill'
                      : 'Complete bill'}
          </Text>
        </Pressable>
      </View>
      <ManagerBottomSheet
        visible={splitSheetOpen}
        title="Split payment"
        subtitle={`Bill total ${formatInr(billTotal)}`}
        onClose={() => setSplitSheetOpen(false)}
        aboveScroll={
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
            <View
              style={[
                styles.splitRemainChip,
                splitOk ? styles.splitRemainChipOk : splitRemaining > 0 ? styles.splitRemainChipWarn : styles.splitRemainChipOver,
              ]}
            >
              <Text style={styles.splitRemainChipLbl}>
                {splitOk ? 'Ready to bill' : splitSum > billTotal ? 'Over by' : 'Still to assign'}
              </Text>
              <Text style={styles.splitRemainChipVal}>
                {splitOk
                  ? formatInr(billTotal)
                  : formatInr(splitSum > billTotal ? splitSum - billTotal : splitRemaining)}
              </Text>
            </View>
          </View>
        }
        footer={
          <View style={{ gap: spacing.sm }}>
            <Pressable
              onPress={confirmSplitSheet}
              disabled={!splitOk}
              style={[styles.paymentDockBtn, !splitOk && styles.paymentDockBtnDisabled]}
            >
              <Text style={styles.paymentDockBtnText}>Use split payment</Text>
            </Pressable>
            <Pressable onPress={useSinglePayment} style={styles.splitSheetSecondaryBtn}>
              <Text style={styles.splitSheetSecondaryText}>Single payment mode</Text>
            </Pressable>
          </View>
        }
      >
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
          <Text style={styles.sheetLabel}>Enter amounts — we auto-fill the rest when possible</Text>
          {(
            [
              { key: 'cash' as const, label: 'Cash', icon: 'cash' as MfgIconName, value: splitCash },
              { key: 'upi' as const, label: 'UPI', icon: 'wallet' as MfgIconName, value: splitUpi },
              { key: 'card' as const, label: 'Card', icon: 'card' as MfgIconName, value: splitCard },
            ] as const
          ).map((row) => (
            <View key={row.key} style={styles.splitRow}>
              <View style={styles.splitRowIcon}>
                <MfgIcon name={row.icon} size={20} color={TRADE_DESK.forest} />
              </View>
              <Text style={styles.splitRowLabel}>{row.label}</Text>
              <View style={styles.splitInputWrap}>
                <Text style={styles.splitRupee}>₹</Text>
                <TextInput
                  value={row.value}
                  onChangeText={(t) => handleSplitChange(row.key, t)}
                  onBlur={() => handleSplitBlur(row.key)}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={TRADE_DESK.meta}
                  style={styles.splitInput}
                />
              </View>
              <Pressable onPress={() => fillSplitBalance(row.key)} hitSlop={8} style={styles.splitFillBtn}>
                <Text style={styles.splitFillBtnText}>Rest</Text>
              </Pressable>
            </View>
          ))}
          <Text style={[styles.splitSumLine, splitOk ? { color: TRADE_DESK.forest } : { color: '#C62828' }]}>
            Total {formatInr(splitSum)} of {formatInr(billTotal)}
          </Text>
        </View>
      </ManagerBottomSheet>
      <Modal
        visible={upiCollectOpen}
        animationType="slide"
        onRequestClose={() => {
          if (!upiMediaPickerOpen && !saving) setUpiCollectOpen(false);
        }}
      >
        {retailBranchId ? (
          <UpiCashfreeCollectView
            retailBranchId={retailBranchId}
            amountInr={upiCollectAmount}
            customerMobile={customerMobile}
            customerName={customerName}
            supplyBillId={pendingUpiBillId ?? undefined}
            upiPaymentLinkEnabled={preferUpiPaymentLink && Boolean(pendingUpiBillId?.trim())}
            dynamicQrEnabled={upiDynamicQrEnabled && !upiPaymentLinkEnabled}
            onMediaPickerActiveChange={setUpiMediaPickerOpen}
            onClose={() => {
              if (!upiMediaPickerOpen) setUpiCollectOpen(false);
            }}
            onCollected={(collect) => {
              setUpiCollectOpen(false);
              const pendingId = pendingUpiBillId;
              setPendingUpiBillId(null);
              if (collect.kind === 'razorpay' && pendingId?.trim()) {
                onComplete({ ...collect, existingBillId: pendingId.trim() });
              } else {
                onComplete(collect);
              }
            }}
          />
        ) : null}
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  chrome: {
    backgroundColor: TRADE_DESK.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  chromeItems: { borderBottomWidth: 0, paddingBottom: spacing.xs },
  chromeItemsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chromeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chromeBack: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  chromeBackPlaceholder: { width: 40, height: 40 },
  backChevronLeft: { transform: [{ rotate: '180deg' }] },
  chromeSearch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
    minHeight: 48,
    ...cardShadow,
  },
  chromeSearchFull: { flex: 1 },
  chromeSearchInput: { flex: 1, fontSize: 16, fontWeight: '600', color: TRADE_DESK.text, paddingVertical: 10 },
  chromeTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: TRADE_DESK.text, textAlign: 'center' },
  gridCell: { width: '48.5%', marginBottom: spacing.md },
  gridCard: {
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    overflow: 'hidden',
    paddingBottom: spacing.sm,
    ...cardShadow,
  },
  gridCardSelected: { borderColor: TRADE_DESK.forestMuted, backgroundColor: '#FAFCF8' },
  gridCardOut: { opacity: 0.5 },
  gridImage: {
    aspectRatio: 1.05,
    backgroundColor: TRADE_DESK.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  flag: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  flagLow: { backgroundColor: '#FBF6EC' },
  flagOut: { backgroundColor: '#FFEBEE' },
  flagText: { fontSize: 9, fontWeight: '800', color: TRADE_DESK.earth },
  favBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  favQuickWrap: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm, gap: 6 },
  favQuickLabel: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  favQuickScroll: { gap: 8, paddingRight: spacing.md },
  favQuickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  favQuickChipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.text, flexShrink: 1 },
  gridName: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.text, lineHeight: 17, marginTop: spacing.sm, marginHorizontal: spacing.sm },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginHorizontal: spacing.sm, marginTop: 4 },
  gridPrice: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  gridMrp: { fontSize: 11, color: TRADE_DESK.muted, textDecorationLine: 'line-through' },
  gridStock: {
    fontSize: 11,
    fontWeight: '700',
    color: TRADE_DESK.muted,
    marginHorizontal: spacing.sm,
    marginTop: 2,
  },
  gridStockLow: { color: TRADE_DESK.earth },
  gridStockOut: { color: TRADE_DESK.alert },
  qtyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.sm,
    marginTop: spacing.sm,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 10,
    paddingVertical: 4,
  },
  qtyBtn: { paddingHorizontal: spacing.md, paddingVertical: 6 },
  qtyVal: { color: '#fff', fontWeight: '800', fontSize: 16 },
  addOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginHorizontal: spacing.sm,
    marginTop: spacing.sm,
    borderWidth: 1.5,
    borderColor: TRADE_DESK.forest,
    borderRadius: 10,
    paddingVertical: 8,
  },
  addOutlineText: { color: TRADE_DESK.forest, fontWeight: '800', fontSize: 13 },
  cartDockWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.md,
    backgroundColor: TRADE_DESK.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0D1A12',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  cartDockInner: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 16,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  lotPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  lotPickTitle: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  lotPickSub: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 4 },
  lotPickQty: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.forest },
  splitEntryRow: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  splitEntryRowOn: { borderColor: TRADE_DESK.forest, backgroundColor: '#E8F5E9' },
  splitSheetSecondaryBtn: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  splitSheetSecondaryText: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.muted },
  cartDockRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cartDockLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cartDockCount: {
    minWidth: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartDockCountText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  cartDockTotals: { flex: 1 },
  cartDockTotal: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  cartDockHint: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600', marginTop: 2 },
  cartDockAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  cartDockActionText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  walkInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    marginBottom: spacing.md,
  },
  walkInBtnText: { fontWeight: '700', color: TRADE_DESK.text },
  sheetLabel: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.textSecondary, marginBottom: 6 },
  mobileField: { marginBottom: spacing.sm },
  mobileInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    fontWeight: '700',
    color: TRADE_DESK.text,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  mobileHint: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 4 },
  lookupMsg: { fontSize: 12, color: TRADE_DESK.muted, marginTop: spacing.sm },
  foundCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.kpi.sales.bg,
  },
  foundName: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  foundSub: { fontSize: 12, color: TRADE_DESK.muted },
  foundContinue: { backgroundColor: TRADE_DESK.forest, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  foundContinueText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  newNameBlock: { marginTop: spacing.md },
  nameInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: TRADE_DESK.text,
    backgroundColor: TRADE_DESK.surface,
    marginBottom: spacing.md,
  },
  flowBody: { flex: 1, backgroundColor: TRADE_DESK.bg },
  flowScroll: { flex: 1 },
  flowScrollContent: { padding: spacing.lg, paddingBottom: spacing.xl },
  flowDock: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: TRADE_DESK.forest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#0D1A12',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
      },
      android: { elevation: 8 },
      default: {},
    }),
  },
  flowDockBtn: {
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
  flowDockBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  card: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  cardEyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, color: TRADE_DESK.muted },
  cardTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  cardSub: { fontSize: 12, color: TRADE_DESK.muted, marginBottom: spacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.divider,
  },
  lineName: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  lineMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  lineLot: { fontSize: 10, color: TRADE_DESK.meta, marginTop: 2, fontWeight: '600' },
  lineAmt: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text },
  codeRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  myCouponBlock: { marginTop: spacing.sm, marginBottom: spacing.sm },
  myCouponLabel: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.meta, marginBottom: 8 },
  myCouponScroll: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  myCouponChip: {
    minWidth: 112,
    maxWidth: 160,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.forest,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  myCouponPct: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.forest },
  myCouponCode: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.text, marginTop: 2, letterSpacing: 0.5 },
  myCouponHint: { fontSize: 10, color: TRADE_DESK.meta, marginTop: 4 },
  walkInDiscountHint: {
    fontSize: 12,
    lineHeight: 17,
    color: TRADE_DESK.textSecondary,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  codeInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontWeight: '700',
    color: TRADE_DESK.text,
  },
  applyBtn: { backgroundColor: TRADE_DESK.forest, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10 },
  applyBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  errorText: { color: TRADE_DESK.alert, fontSize: 12, marginTop: 6 },
  totalsCard: {
    marginTop: spacing.lg,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  totalLabel: { fontSize: 14, color: TRADE_DESK.muted, fontWeight: '500' },
  totalLabelLarge: { fontSize: 16, fontWeight: '700', color: TRADE_DESK.text },
  totalValue: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  totalValueLarge: { fontSize: 20, fontWeight: '800' },
  totalDivider: { height: StyleSheet.hairlineWidth, backgroundColor: TRADE_DESK.divider, marginVertical: spacing.sm },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 16,
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  payAmountStrip: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    marginBottom: spacing.sm,
    ...cardShadow,
  },
  payAmountLbl: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted, letterSpacing: 0.3 },
  payAmountValue: { fontSize: 36, fontWeight: '800', color: TRADE_DESK.forest, marginTop: 4, letterSpacing: -0.5 },
  printerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  printerStatusOn: { backgroundColor: TRADE_DESK.kpi.sales.bg, borderColor: TRADE_DESK.forestMuted },
  printerStatusOff: { backgroundColor: TRADE_DESK.surfaceMuted, borderColor: TRADE_DESK.border },
  printerStatusText: { flex: 1, fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted },
  payModes: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  payMode: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 2,
    borderColor: TRADE_DESK.border,
    minHeight: 100,
    justifyContent: 'center',
  },
  payModeOn: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forest },
  payModeIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  payModeIconWrapOn: { backgroundColor: '#E8F3EC' },
  payModeLbl: { marginTop: 8, fontSize: 14, fontWeight: '800', color: TRADE_DESK.muted },
  upiQrCard: { marginTop: spacing.lg, alignItems: 'center' },
  upiQrTitle: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  upiQrBranch: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 4 },
  upiQrWrap: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  upiQrVpa: { marginTop: spacing.sm, fontSize: 13, fontWeight: '700', color: TRADE_DESK.text },
  upiQrAmount: { marginTop: 4, fontSize: 22, fontWeight: '800', color: TRADE_DESK.forest },
  upiOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.lg,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: TRADE_DESK.forest,
    backgroundColor: TRADE_DESK.kpi.sales.bg,
  },
  upiOpenBtnText: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.forest },
  upiQrHint: {
    marginTop: spacing.md,
    fontSize: 11,
    lineHeight: 16,
    color: TRADE_DESK.muted,
    textAlign: 'center',
  },
  splitToggle: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  splitToggleOn: { borderColor: TRADE_DESK.forest, backgroundColor: '#E8F5E9' },
  splitToggleText: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  splitToggleTextOn: { color: TRADE_DESK.forestDeep },
  splitToggleHint: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  paymentDock: {
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: TRADE_DESK.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0D1A12',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  paymentDockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 15,
    minHeight: 52,
  },
  paymentDockBtnDisabled: { opacity: 0.45 },
  paymentDockBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  splitRemainChip: {
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitRemainChipOk: { backgroundColor: TRADE_DESK.kpi.sales.bg },
  splitRemainChipWarn: { backgroundColor: '#FFF8E1' },
  splitRemainChipOver: { backgroundColor: '#FFEBEE' },
  splitRemainChipLbl: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted },
  splitRemainChipVal: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  splitRowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.kpi.sales.bg,
  },
  splitRowLabel: { width: 40, fontWeight: '700', fontSize: 13, color: TRADE_DESK.text },
  splitInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    backgroundColor: '#fff',
    minHeight: 46,
  },
  splitRupee: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.muted, marginRight: 4 },
  splitInput: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: TRADE_DESK.text,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  splitFillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  splitFillBtnText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.forest },
  splitSumLine: { marginTop: spacing.md, fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted },
  payModeLblOn: { color: TRADE_DESK.forest },
});
