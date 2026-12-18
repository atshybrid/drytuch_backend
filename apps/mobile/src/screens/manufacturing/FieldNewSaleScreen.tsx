import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { Banner, Chip, Text, useTheme } from 'react-native-paper';
import { manufacturingApi } from '../../lib/api';
import { useFieldDesk } from '../../lib/field-context';
import { useFieldSalePrint } from '../../hooks/use-field-sale-print';
import { usePrinter } from '../../lib/printer-context';
import { isSalePrinterReady } from '../../lib/printer-sale-ready';
import { unwrapData } from '../../lib/unwrap';
import { formatInr } from '../../lib/format';
import { LoadingState } from '../../components/ui';
import {
  SaleCartFooter,
  SaleCustomerBottomSheet,
  SalePaymentPanel,
  SaleFavouritesQuickRow,
  SaleProductGridCard,
  SaleReviewPanel,
  SaleStepChrome,
  type CustomerSheetPhase,
} from '../../components/manufacturing/manager-sale-flow-ui';
import { useAuth } from '../../lib/auth-context';
import { useSaleFavorites, useSalePrefsScope } from '../../lib/branch-sale-favorites';
import {
  FieldB2BPartnerSheet,
  FieldPaymentModeChips,
  FieldSaleKindChips,
  type FieldPayMode,
  type FieldSaleKind,
} from '../../components/manufacturing/field-desk-ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import type { FieldTabParamList } from '../../navigation/types';
import type { CartLine, CatalogProduct, PaymentMode, SaleCustomer, SaleStep } from './sales/sale-types';
import { cartTotals, catalogFromVanStock } from './sales/sale-utils';
import { spacing } from '../../theme/design-tokens';
import { useMfgGstTreatment } from '../../hooks/use-mfg-gst-treatment';
import { useMfgUpiPayConfig } from '../../hooks/use-mfg-upi-pay-config';
import { useUpiDynamicQrEnabled } from '../../hooks/use-upi-dynamic-qr-enabled';
import type { UpiCollectResult } from '../../features/payment-collect/UpiCashfreeCollectView';
import { buildSplitPaymentsFromFields } from './sales/split-payment-utils';

type FieldSaleRoute = RouteProp<FieldTabParamList, 'FieldSale'>;

export function FieldNewSaleScreen() {
  const route = useRoute<FieldSaleRoute>();
  const { user } = useAuth();
  const { desk, routeToday, nextRouteStop, refresh } = useFieldDesk();
  const printFieldBill = useFieldSalePrint();
  const { config, nativeAvailable } = usePrinter();
  const printerReady = isSalePrinterReady(nativeAvailable, config);
  const theme = useTheme();
  const { gstTreatment } = useMfgGstTreatment();
  const fieldUpiLabel = desk?.warehouse?.name ?? nextRouteStop?.name;
  const fieldRetailBranchId = desk?.vehicle?.fleetRetailBranchId?.trim() || undefined;
  const { upiConfig } = useMfgUpiPayConfig({
    retailBranchId: fieldRetailBranchId,
    branchName: fieldUpiLabel,
  });
  const { upiDynamicQrEnabled, upiPaymentLinkEnabled, razorpayCheckoutEnabled } =
    useUpiDynamicQrEnabled();

  const [saleKind, setSaleKind] = useState<FieldSaleKind>(route.params?.saleKind ?? 'B2B');
  const [loading, setLoading] = useState(true);
  const [stockRows, setStockRows] = useState<Array<Record<string, unknown>>>([]);
  const [workSiteId, setWorkSiteId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [step, setStep] = useState<SaleStep>('items');
  const [search, setSearch] = useState('');
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  const { scope: favScope, legacyScope: favLegacyScope } = useSalePrefsScope(
    desk?.warehouse?.id,
    user,
    'field',
  );
  const { favoriteIds, toggleFavorite, isFavorite, saleRank, bumpAfterSale } = useSaleFavorites(
    favScope,
    favLegacyScope,
  );

  const [b2bPartnerSheet, setB2bPartnerSheet] = useState(false);
  const [customerSheet, setCustomerSheet] = useState(false);
  const [customer, setCustomer] = useState<SaleCustomer>({ kind: 'walkin', name: 'Walk-in customer' });
  const [mobile, setMobile] = useState('');
  const [newName, setNewName] = useState('');
  const [sheetPhase, setSheetPhase] = useState<CustomerSheetPhase>('mobile');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [foundName, setFoundName] = useState<string | undefined>();

  const [fieldPayMode, setFieldPayMode] = useState<FieldPayMode>('CREDIT');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [transactionRef, setTransactionRef] = useState('');
  const [splitPay, setSplitPay] = useState(false);
  const [splitCash, setSplitCash] = useState('');
  const [splitUpi, setSplitUpi] = useState('');
  const [splitCard, setSplitCard] = useState('');

  const lookupDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSearchedDigits = useRef('');

  useFocusEffect(
    useCallback(() => {
      if (route.params?.saleKind) setSaleKind(route.params.saleKind);
    }, [route.params?.saleKind]),
  );

  useEffect(() => {
    if (saleKind === 'B2B') {
      setFieldPayMode('CREDIT');
    } else {
      setFieldPayMode('CASH');
      setPaymentMode('CASH');
    }
  }, [saleKind]);

  const load = useCallback(async () => {
    if (!desk?.warehouse?.id) {
      setLoading(false);
      setStockRows([]);
      return;
    }
    setLoading(true);
    try {
      const res = await manufacturingApi.warehouseStock(desk.warehouse.id);
      const data = unwrapData<{ items?: Array<Record<string, unknown>> }>(res.data);
      const items = (data.items ?? []).filter(
        (l) => Number(l.quantityOnHand ?? l.quantity ?? l.qty ?? 0) > 0,
      );
      setStockRows(items);
    } catch {
      setStockRows([]);
    } finally {
      setLoading(false);
    }
  }, [desk?.warehouse?.id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const catalog = useMemo(() => catalogFromVanStock(stockRows), [stockRows]);
  const shopOptions = routeToday?.stops?.length ? routeToday.stops : (desk?.workSites ?? []);

  useEffect(() => {
    if (nextRouteStop) {
      setWorkSiteId(nextRouteStop.workSiteId);
      if (saleKind === 'B2B') {
        setCustomer({ kind: 'walkin', name: nextRouteStop.name });
      }
      return;
    }
    if (desk?.workSites.length === 1) {
      setWorkSiteId(desk.workSites[0].id);
    }
  }, [desk?.workSites, nextRouteStop?.workSiteId, nextRouteStop?.name, saleKind]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = catalog.filter((p) => {
      if (favouritesOnly && !favoriteIds.has(p.variantId)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku?.toLowerCase().includes(q) ?? false) ||
        (p.barcode?.includes(q) ?? false)
      );
    });
    if (!q && !favouritesOnly) {
      list = [...list].sort((a, b) => {
        const af = favoriteIds.has(a.variantId) ? 0 : 1;
        const bf = favoriteIds.has(b.variantId) ? 0 : 1;
        if (af !== bf) return af - bf;
        const ar = saleRank(a.variantId);
        const br = saleRank(b.variantId);
        if (ar !== br) return br - ar;
        return a.name.localeCompare(b.name);
      });
    }
    return list;
  }, [catalog, search, favouritesOnly, favoriteIds, saleRank]);

  const { topSellerQuickPicks, favouriteQuickPicks } = useMemo(() => {
    if (search.trim() || favouritesOnly) {
      return { topSellerQuickPicks: [], favouriteQuickPicks: [] };
    }
    const inStock = catalog.filter((p) => p.stock > 0);
    const topSellerQuickPicks = [...inStock]
      .filter((p) => saleRank(p.variantId) > 0)
      .sort((a, b) => saleRank(b.variantId) - saleRank(a.variantId))
      .slice(0, 12);
    const topIds = new Set(topSellerQuickPicks.map((p) => p.variantId));
    const favouriteQuickPicks = inStock
      .filter((p) => favoriteIds.has(p.variantId) && !topIds.has(p.variantId))
      .slice(0, 12);
    return { topSellerQuickPicks, favouriteQuickPicks };
  }, [catalog, favoriteIds, search, favouritesOnly, saleRank]);

  const totals = useMemo(() => cartTotals(cart, 0, gstTreatment), [cart, gstTreatment]);
  const itemCount = totals.itemCount;
  const lowStockThreshold = 5;

  const cartQty = (variantId: string) => cart.find((l) => l.variantId === variantId)?.qty ?? 0;

  const tryAddOne = (p: CatalogProduct) => {
    const qty = cartQty(p.variantId);
    if (qty >= p.stock) {
      Alert.alert('Stock', `Only ${p.stock} on van`);
      return;
    }
    setCart((prev) => {
      const i = prev.findIndex((l) => l.variantId === p.variantId);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [...prev, { variantId: p.variantId, name: p.name, qty: 1, rate: p.rate, gst: p.gst }];
    });
  };

  const decrease = (variantId: string) => {
    setCart((prev) => {
      const i = prev.findIndex((l) => l.variantId === variantId);
      if (i < 0) return prev;
      const next = [...prev];
      if (next[i].qty <= 1) return prev.filter((l) => l.variantId !== variantId);
      next[i] = { ...next[i], qty: next[i].qty - 1 };
      return next;
    });
  };

  const customerLabel =
    customer.kind === 'walkin'
      ? customer.name
      : `${customer.name}${customer.mobile ? ` · ${customer.mobile}` : ''}`;

  const openCustomerSheet = () => {
    if (!cart.length) {
      Alert.alert('Cart', 'Add products first');
      return;
    }
    if (!workSiteId) {
      Alert.alert('Shop', 'Select shop / visit location');
      return;
    }
    if (saleKind === 'B2B') {
      setB2bPartnerSheet(true);
      return;
    }
    setMobile('');
    setNewName('');
    setFoundName(undefined);
    setSheetPhase('mobile');
    lastSearchedDigits.current = '';
    setCustomerSheet(true);
  };

  const handleMobileChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 10);
    setMobile(digits);
    if (digits.length < 10) {
      setSheetPhase('mobile');
      setFoundName(undefined);
      setNewName('');
      setLookupLoading(false);
      lastSearchedDigits.current = '';
    }
  };

  const lookupMobile = useCallback(async () => {
    const digits = mobile.replace(/\D/g, '').slice(-10);
    if (digits.length < 10 || digits === lastSearchedDigits.current) return;
    setLookupLoading(true);
    try {
      const res = await manufacturingApi.listCustomers(digits);
      const data = unwrapData<{ partners?: Array<Record<string, unknown>> }>(res.data);
      const match =
        data.partners?.find((p) => String(p.mobile ?? '').replace(/\D/g, '').slice(-10) === digits) ??
        data.partners?.[0];
      lastSearchedDigits.current = digits;
      if (match) {
        setFoundName(String(match.displayName ?? 'Customer'));
        setCustomer({
          kind: 'existing',
          partnerId: String(match.id),
          name: String(match.displayName ?? ''),
          mobile: digits,
        });
        setSheetPhase('found');
      } else {
        setNewName('');
        setSheetPhase('new-name');
      }
    } catch {
      lastSearchedDigits.current = digits;
      setSheetPhase('new-name');
    } finally {
      setLookupLoading(false);
    }
  }, [mobile]);

  useEffect(() => {
    if (!customerSheet) return;
    const digits = mobile.replace(/\D/g, '').slice(-10);
    if (digits.length < 10) return;
    if (lookupDebounce.current) clearTimeout(lookupDebounce.current);
    lookupDebounce.current = setTimeout(() => void lookupMobile(), 400);
    return () => {
      if (lookupDebounce.current) clearTimeout(lookupDebounce.current);
    };
  }, [mobile, customerSheet, lookupMobile]);

  const saveNewCustomer = async () => {
    const digits = mobile.replace(/\D/g, '').slice(-10);
    if (!newName.trim() || digits.length < 10) {
      Alert.alert('Customer', 'Enter name and valid mobile');
      return;
    }
    try {
      const res = await manufacturingApi.quickCreateCustomer({ displayName: newName.trim(), mobile: digits });
      const data = unwrapData<{ partner?: Record<string, unknown> }>(res.data);
      const p = data.partner;
      if (!p) throw new Error('Could not save customer');
      setCustomer({
        kind: 'existing',
        partnerId: String(p.id),
        name: String(p.displayName ?? newName),
        mobile: digits,
      });
      setCustomerSheet(false);
      setStep('review');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save customer');
    }
  };

  const goBack = () => {
    if (step === 'payment') setStep('review');
    else if (step === 'review') setStep('items');
  };

  const goPayment = () => {
    if (saleKind === 'B2B' && !customer.partnerId) {
      Alert.alert('B2B', 'Select a registered shop / customer (party).');
      return;
    }
    setStep('payment');
  };

  const createPendingUpiBill = useCallback(async (): Promise<{ billId: string } | null> => {
    if (!desk?.warehouse?.id || !workSiteId || !cart.length) return null;
    try {
      const digits = customer.mobile ?? mobile.replace(/\D/g, '').slice(-10);
      const res = await manufacturingApi.createSupplyBill({
        saleChannel: saleKind,
        workSiteId,
        warehouseId: desk.warehouse.id,
        partnerId: customer.partnerId,
        customerName:
          saleKind === 'B2C' && customer.kind === 'walkin'
            ? digits
              ? `${customer.name} (${digits})`
              : customer.name
            : customer.name,
        customerMobile: digits || undefined,
        paymentMode: 'UPI',
        paymentAwaitingApproval: true,
        gstTreatment,
        lines: cart.map((l) => ({
          tenantProductVariantId: l.variantId,
          productName: l.name,
          quantity: l.qty,
          rate: l.rate,
          uom: 'PCS',
        })),
      });
      const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
      const id = data.bill?.id;
      if (!id) throw new Error('Bill not saved');
      return { billId: String(id) };
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save bill');
      return null;
    }
  }, [cart, customer, desk?.warehouse?.id, gstTreatment, mobile, saleKind, workSiteId]);

  const complete = async (upiCollect?: UpiCollectResult) => {
    if (!desk?.warehouse?.id || !workSiteId || !cart.length) return;
    setSaving(true);
    const saleTotal = totals.grandTotal;
    try {
      const isCredit = saleKind === 'B2B' && fieldPayMode === 'CREDIT';
      const useSplit = splitPay && !isCredit;
      const payMode =
        isCredit ? 'CREDIT' : useSplit ? 'SPLIT' : saleKind === 'B2B' ? fieldPayMode : paymentMode;
      const splitUpiAmount = Math.round(Number(splitUpi || 0) * 100) / 100;

      if (upiCollect?.kind === 'payment_link_paid') {
        const bill = upiCollect.apiPayload;
        bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
        if (printerReady && desk && bill) {
          try {
            await printFieldBill(desk, bill);
          } catch (e) {
            Alert.alert('Print failed', e instanceof Error ? e.message : 'Check printer in More');
          }
        }
        const msg = bill?.billNo ? `Bill ${String(bill.billNo)}` : 'Bill saved';
        Alert.alert('Sale complete', msg);
        setCart([]);
        setStep('items');
        if (saleKind === 'B2C') setCustomer({ kind: 'walkin', name: 'Walk-in customer' });
        void refresh();
        void load();
        return;
      }

      if (upiCollect?.kind === 'manual' && upiCollect.existingBillId) {
        const payAmount = useSplit && splitUpiAmount > 0 ? splitUpiAmount : saleTotal;
        const res = await manufacturingApi.recordBillPayment(upiCollect.existingBillId, {
          amount: payAmount,
          paymentMode: 'UPI',
          transactionRef: upiCollect.transactionRef,
          documentUrl: upiCollect.documentUrl,
          documentName: upiCollect.documentName,
        });
        const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
        const bill = data.bill;
        bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
        if (printerReady && desk && bill) {
          try {
            await printFieldBill(desk, bill);
          } catch (e) {
            Alert.alert('Print failed', e instanceof Error ? e.message : 'Check printer in More');
          }
        }
        const msg = bill?.billNo ? `Bill ${String(bill.billNo)}` : 'UPI recorded';
        Alert.alert('Sale complete', msg);
        setCart([]);
        setStep('items');
        if (saleKind === 'B2C') setCustomer({ kind: 'walkin', name: 'Walk-in customer' });
        void refresh();
        void load();
        return;
      }

      const payments = useSplit
        ? buildSplitPaymentsFromFields(splitCash, splitUpi, splitCard, saleTotal)
        : undefined;
      if (useSplit && (!payments?.length || payments.length < 2)) {
        Alert.alert('Split payment', 'Enter at least two modes that add up to the bill total.');
        return;
      }

      const digits = customer.mobile ?? mobile.replace(/\D/g, '').slice(-10);
      const res = await manufacturingApi.createSupplyBill({
        saleChannel: saleKind,
        workSiteId,
        warehouseId: desk.warehouse.id,
        partnerId: customer.partnerId,
        customerName:
          saleKind === 'B2C' && customer.kind === 'walkin'
            ? digits
              ? `${customer.name} (${digits})`
              : customer.name
            : customer.name,
        customerMobile: digits || undefined,
        paymentMode: payMode,
        payments,
        transactionRef:
          upiCollect?.kind === 'manual'
            ? upiCollect.transactionRef
            : !useSplit || splitUpiAmount > 0
              ? transactionRef.trim() || undefined
              : undefined,
        cashfreeOrderId:
          upiCollect?.kind === 'cashfree' ? upiCollect.cashfreeOrderId : undefined,
        razorpayOrderId:
          upiCollect?.kind === 'razorpay' ? upiCollect.razorpayOrderId : undefined,
        razorpayPaymentId:
          upiCollect?.kind === 'razorpay' ? upiCollect.razorpayPaymentId : undefined,
        razorpaySignature:
          upiCollect?.kind === 'razorpay' ? upiCollect.razorpaySignature : undefined,
        paymentProofUrl:
          upiCollect?.kind === 'manual' ? upiCollect.documentUrl : undefined,
        paymentProofName:
          upiCollect?.kind === 'manual' ? upiCollect.documentName : undefined,
        gstTreatment,
        lines: cart.map((l) => ({
          tenantProductVariantId: l.variantId,
          productName: l.name,
          quantity: l.qty,
          rate: l.rate,
          uom: 'PCS',
        })),
      });
      const bill = unwrapData<{ bill?: Record<string, unknown> }>(res.data).bill;
      bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
      const billId = bill?.id ? String(bill.id) : null;
      let fullBill = bill;
      if (billId) {
        try {
          const detail = await manufacturingApi.getSupplyBill(billId);
          fullBill = unwrapData<{ bill?: Record<string, unknown> }>(detail.data).bill ?? bill;
        } catch {
          /* use create response */
        }
      }
      if (printerReady && desk && fullBill) {
        try {
          await printFieldBill(desk, fullBill);
        } catch (e) {
          Alert.alert('Print failed', e instanceof Error ? e.message : 'Check printer in More');
        }
      }
      const msg = fullBill?.billNo ? `Bill ${String(fullBill.billNo)}` : 'Bill saved';
      Alert.alert('Sale complete', isCredit ? `${msg} — collect later from Collect tab.` : msg);
      setCart([]);
      setStep('items');
      if (saleKind === 'B2C') setCustomer({ kind: 'walkin', name: 'Walk-in customer' });
      void refresh();
      void load();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not create bill');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !catalog.length) return <LoadingState message="Loading van stock…" />;

  if (step === 'review') {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <SaleStepChrome step={step} onBack={goBack} />
        <SaleReviewPanel
          customerLabel={customerLabel}
          cart={cart}
          discountPct="0"
          couponCode=""
          onCouponCode={() => {}}
          onApplyCoupon={() => {}}
          subtotal={totals.subtotal}
          tax={totals.tax}
          discount={totals.discount}
          grandTotal={totals.grandTotal}
          onContinue={goPayment}
        />
        <FieldB2BPartnerSheet
          visible={b2bPartnerSheet}
          onClose={() => setB2bPartnerSheet(false)}
          onSelect={(p) => {
            setCustomer({ kind: 'existing', partnerId: p.id, name: p.name, mobile: p.mobile });
            setStep('review');
          }}
        />
      </View>
    );
  }

  if (step === 'payment') {
    const b2bCredit = saleKind === 'B2B' && fieldPayMode === 'CREDIT';
    const panelMode: PaymentMode =
      saleKind === 'B2B'
        ? fieldPayMode === 'BANK'
          ? 'BANK'
          : fieldPayMode === 'UPI'
            ? 'UPI'
            : 'CASH'
        : paymentMode;

    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <SaleStepChrome step={step} onBack={goBack} />
        {saleKind === 'B2B' ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
            <FieldPaymentModeChips
              modes={['CREDIT', 'CASH', 'UPI', 'BANK']}
              value={fieldPayMode}
              onChange={setFieldPayMode}
            />
          </View>
        ) : null}
        {b2bCredit ? (
          <View style={{ flex: 1, padding: spacing.lg, justifyContent: 'space-between' }}>
            <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant, lineHeight: 24 }}>
              Credit bill for {customer.name} — {formatInr(totals.grandTotal)} will show in party dues.
            </Text>
            <SaleCartFooter
              itemCount={itemCount}
              total={totals.grandTotal}
              label={saving ? 'Saving…' : 'Create credit bill'}
              onPress={() => void complete()}
              disabled={saving}
            />
          </View>
        ) : (
          <SalePaymentPanel
            grandTotal={totals.grandTotal}
            mode={panelMode}
            onModeChange={(m) => {
              if (saleKind === 'B2B') setFieldPayMode(m);
              else setPaymentMode(m);
            }}
            transactionRef={transactionRef}
            onTransactionRef={setTransactionRef}
            splitPay={splitPay}
            onSplitPayChange={setSplitPay}
            splitCash={splitCash}
            splitUpi={splitUpi}
            splitCard={splitCard}
            onSplitCashChange={setSplitCash}
            onSplitUpiChange={setSplitUpi}
            onSplitCardChange={setSplitCard}
            saving={saving}
            onComplete={(collect) => void complete(collect)}
            printerReady={printerReady}
            retailBranchId={fieldRetailBranchId}
            customerMobile={
              (customer.mobile ?? mobile.replace(/\D/g, '').slice(-10)) || undefined
            }
            customerName={customer.name}
            upiDynamicQrEnabled={upiDynamicQrEnabled}
            upiPaymentLinkEnabled={upiPaymentLinkEnabled}
            razorpayCheckoutEnabled={razorpayCheckoutEnabled}
            onCreatePendingUpiBill={fieldRetailBranchId ? createPendingUpiBill : undefined}
            upiVpa={upiConfig.vpa}
            upiPayeeName={upiConfig.payeeName}
            branchLabel={fieldUpiLabel}
          />
        )}
      </View>
    );
  }

  const selectedShop = shopOptions.find((s) => {
    const id = 'workSiteId' in s ? s.workSiteId : s.id;
    return id === workSiteId;
  });

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <SaleStepChrome step="items" search={search} onSearchChange={setSearch} />
      <FieldSaleKindChips value={saleKind} onChange={setSaleKind} />
      {!desk?.warehouse ? (
        <Banner visible icon="alert">No van warehouse — ask HR to link field warehouse.</Banner>
      ) : null}
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs }}>
        <Text variant="labelMedium" style={{ fontWeight: '700', color: TRADE_DESK.muted }}>
          Shop (visit required){routeToday?.route ? ` · ${routeToday.route.code}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {shopOptions.map((s, index) => {
            const id = 'workSiteId' in s ? s.workSiteId : s.id;
            const visited = 'visitedAt' in s && s.visitedAt;
            const active = workSiteId === id;
            return (
              <Chip
                key={String(id)}
                selected={active}
                onPress={() => setWorkSiteId(String(id))}
                icon={visited ? 'check' : undefined}
              >
                {routeToday?.stops?.length ? `${index + 1}. ` : ''}
                {s.name}
              </Chip>
            );
          })}
        </View>
        {selectedShop ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{selectedShop.code}</Text>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <Chip
          selected={favouritesOnly}
          onPress={() => setFavouritesOnly((v) => !v)}
          compact
          icon={favouritesOnly ? 'star' : 'star-outline'}
        >
          Favourites{favoriteIds.size ? ` (${favoriteIds.size})` : ''}
        </Chip>
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(p) => p.variantId}
        numColumns={2}
        columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: spacing.md }}
        contentContainerStyle={{ paddingBottom: 150 }}
        ListHeaderComponent={
          topSellerQuickPicks.length || favouriteQuickPicks.length ? (
            <View>
              {topSellerQuickPicks.length ? (
                <SaleFavouritesQuickRow
                  title="Top sellers"
                  products={topSellerQuickPicks}
                  onPress={(p) => tryAddOne(p)}
                />
              ) : null}
              {favouriteQuickPicks.length ? (
                <SaleFavouritesQuickRow
                  title="Favourites"
                  products={favouriteQuickPicks}
                  onPress={(p) => tryAddOne(p)}
                />
              ) : null}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', padding: spacing.xl, color: TRADE_DESK.muted }}>
            {favouritesOnly
              ? 'Star products from the grid to build your favourites list.'
              : 'No stock on van — receive transfer from Van stock'}
          </Text>
        }
        renderItem={({ item }) => (
          <SaleProductGridCard
            product={item}
            qty={cartQty(item.variantId)}
            lowStockThreshold={lowStockThreshold}
            onAdd={() => tryAddOne(item)}
            onRemove={() => decrease(item.variantId)}
            onLongPress={() => {}}
            isFavorite={isFavorite(item.variantId)}
            onToggleFavorite={favScope ? () => toggleFavorite(item.variantId) : undefined}
          />
        )}
      />
      <SaleCartFooter
        itemCount={itemCount}
        total={totals.grandTotal}
        label="Continue"
        hint={saleKind === 'B2B' ? 'Party & review' : 'Customer & review'}
        onPress={openCustomerSheet}
      />
      <SaleCustomerBottomSheet
        visible={customerSheet}
        onClose={() => setCustomerSheet(false)}
        mobile={mobile}
        onMobileChange={handleMobileChange}
        lookupLoading={lookupLoading}
        foundName={foundName}
        newName={newName}
        onNewNameChange={setNewName}
        phase={sheetPhase}
        onWalkIn={() => {
          setCustomer({ kind: 'walkin', name: 'Walk-in customer' });
          setCustomerSheet(false);
          setStep('review');
        }}
        onSaveNew={() => void saveNewCustomer()}
        onContinueFound={() => {
          setCustomerSheet(false);
          setStep('review');
        }}
      />
      <FieldB2BPartnerSheet
        visible={b2bPartnerSheet}
        onClose={() => setB2bPartnerSheet(false)}
        onSelect={(p) => {
          setCustomer({ kind: 'existing', partnerId: p.id, name: p.name, mobile: p.mobile });
          setB2bPartnerSheet(false);
          setStep('review');
        }}
      />
    </View>
  );
}
