import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, Chip, Text, useTheme } from 'react-native-paper';
import { ApiError } from '@gumasta/mobile-api';
import { manufacturingApi } from '../../lib/api';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import {
  getUserPermissions,
  mfgCanBranchSales,
  mfgIsBillerDesk,
  mfgIsBranchManager,
} from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { navigateToBillerDashboardTab } from '../../lib/biller-shift-nav';
import { getBillerCounterUi } from '../../lib/biller-counter-ui';
import { useBranchStock } from '../../hooks/use-branch-stock';
import { useMyRetailDiscountCoupons, type SaleDiscountCustomerContext } from '../../hooks/use-my-retail-discount-coupons';
import { formatInr } from '../../lib/format';
import { resolveLotCode } from '../../lib/stock-lot-labels';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { BulkEditModal } from '../../components/sales-ui';
import {
  SaleCartFooter,
  SaleCustomerBottomSheet,
  SalePaymentPanel,
  SaleFavouritesQuickRow,
  SaleProductGridCard,
  SaleOutletLotPicker,
  SaleReviewPanel,
  SaleStepChrome,
  type CustomerSheetPhase,
} from '../../components/manufacturing/manager-sale-flow-ui';
import { useSaleFavorites, useSalePrefsScope } from '../../lib/branch-sale-favorites';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { useBranchSalePrint, prefetchRetailBranchForPrint } from '../../hooks/use-branch-sale-print';
import { useUpiDynamicQrEnabled } from '../../hooks/use-upi-dynamic-qr-enabled';
import { usePrinter } from '../../lib/printer-context';
import { isSalePrinterReady } from '../../lib/printer-sale-ready';
import {
  SalePrintSlipOverlay,
  type SalePrintOverlayPhase,
} from '../../components/manufacturing/sale-print-slip-overlay';
import { BranchStackParamList } from '../../navigation/types';
import {
  CounterClosedForTodayPanel,
  ManagerHandoverPendingPanel,
} from '../../components/manufacturing/manager-handover-pending-panel';
import type {
  CartLine,
  CatalogProduct,
  OutletLotOption,
  PaymentMode,
  SaleCustomer,
  SaleStep,
} from './sales/sale-types';
import { cartTotals, catalogFromBranchStock, catalogFromFgProducts, mergeCatalog } from './sales/sale-utils';
import { spacing } from '../../theme/design-tokens';
import { useFgCatalog } from '../../lib/use-fg-catalog';
import { useMfgGstTreatment } from '../../hooks/use-mfg-gst-treatment';
import { useMfgUpiPayConfig } from '../../hooks/use-mfg-upi-pay-config';
import { buildSplitPaymentsFromFields } from './sales/split-payment-utils';
import { BarcodeScannerModal } from '../../components/barcode-scanner-modal';
import { resolveSaleFromFgLabelScan } from './sales/fg-label-sale-scan';
import { useTabOptions } from '../../navigation/useTabOptions';
import { useIntervalWhileFocused } from '../../hooks/use-interval-while-focused';

export function BranchNewSaleScreen() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const theme = useTheme();
  const permissions = getUserPermissions(user);
  const navProfile = getBranchNavProfile(permissions, branch?.deskRole);
  const isManager = mfgIsBranchManager(permissions);
  const isBiller = mfgIsBillerDesk(permissions);
  const tabOptions = useTabOptions();
  const {
    payload: counterPayload,
    blockReason: counterBlockReason,
    canBill: counterCanBill,
    loading: counterGateLoading,
    reload: reloadCounterGate,
  } = useBillerCounterGate();
  const managerDesk = counterPayload.permissions.canBillWithoutCounterOpen;
  const { config, nativeAvailable } = usePrinter();
  const printBranchBill = useBranchSalePrint();
  const printerReady = isSalePrinterReady(nativeAvailable, config);
  useEffect(() => {
    prefetchRetailBranchForPrint(branch?.id ?? '');
  }, [branch?.id]);
  const { upiDynamicQrEnabled, upiPaymentLinkEnabled, razorpayCheckoutEnabled } =
    useUpiDynamicQrEnabled();
  const {
    items: stockItems,
    summary: stockSummary,
    loading: stockLoading,
    error: stockError,
    reload: reloadStock,
    saleGstTreatment: stockGstTreatment,
  } = useBranchStock(branch?.id);
  const { products: fgProducts } = useFgCatalog(branch?.id);
  const { gstTreatment: settingsGst, refresh: refreshGst } = useMfgGstTreatment();
  const { upiConfig, refresh: refreshUpiConfig } = useMfgUpiPayConfig({
    retailBranchId: branch?.id,
    branchName: branch?.name,
  });
  const gstTreatment = stockGstTreatment ?? settingsGst;
  const catalog = useMemo(() => {
    const fgList = fgProducts ?? [];
    if (stockItems.length > 0) {
      return mergeCatalog(stockItems as Array<Record<string, unknown>>, fgList);
    }
    if (fgList.length) {
      return catalogFromFgProducts(fgList, stockItems);
    }
    return catalogFromBranchStock(stockItems);
  }, [stockItems, fgProducts]);
  const lowStockThreshold = stockSummary.lowStockThreshold || 10;

  useFocusEffect(
    useCallback(() => {
      void reloadStock();
      void refreshGst();
      void refreshUpiConfig();
    }, [reloadStock, refreshGst, refreshUpiConfig]),
  );

  useFocusEffect(
    useCallback(() => {
      if (isBiller || isManager) void reloadCounterGate();
    }, [isBiller, isManager, reloadCounterGate]),
  );

  const handoverPending =
    counterBlockReason === 'pending_approval' || counterPayload.billingStatus === 'CLOSED_PENDING';
  useIntervalWhileFocused(20_000, handoverPending, () => {
    void reloadCounterGate();
  });

  const saleOnBranchTab = navProfile === 'manager';
  useFocusEffect(
    useCallback(() => {
      const tabNav = navigation.getParent();
      if (!saleOnBranchTab || tabNav?.getState()?.type !== 'tab') return;
      tabNav.setOptions({ tabBarStyle: { display: 'none' } });
      return () => {
        tabNav.setOptions({ tabBarStyle: tabOptions.tabBarStyle });
      };
    }, [navigation, saleOnBranchTab, tabOptions.tabBarStyle]),
  );

  const [cart, setCart] = useState<CartLine[]>([]);
  const [step, setStep] = useState<SaleStep>('items');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('ALL');
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  const { scope: favScope, legacyScope: favLegacyScope } = useSalePrefsScope(branch?.id, user, 'branch');
  const { favoriteIds, toggleFavorite, isFavorite, saleRank, bumpAfterSale } = useSaleFavorites(
    favScope,
    favLegacyScope,
  );

  const [customerSheet, setCustomerSheet] = useState(false);
  const [customer, setCustomer] = useState<SaleCustomer>({ kind: 'walkin', name: 'Walk-in customer' });
  const [mobile, setMobile] = useState('');
  const [newName, setNewName] = useState('');
  const [sheetPhase, setSheetPhase] = useState<CustomerSheetPhase>('mobile');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [foundName, setFoundName] = useState<string | undefined>();

  const [discountPct, setDiscountPct] = useState('0');
  const [couponDiscountFlat, setCouponDiscountFlat] = useState(0);
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);
  const saleDiscountCustomer = useMemo((): SaleDiscountCustomerContext => {
    const digits =
      mobile.replace(/\D/g, '').slice(-10) ||
      customer.mobile?.replace(/\D/g, '').slice(-10) ||
      undefined;
    return {
      isWalkIn: customer.kind === 'walkin',
      partnerId: customer.kind === 'walkin' ? undefined : customer.partnerId,
      mobile: digits,
    };
  }, [customer, mobile]);
  useEffect(() => {
    if (customer.kind === 'existing') {
      lastRegisteredCustomerRef.current = customer;
    }
  }, [customer]);
  const {
    coupons: myDiscountCoupons,
    staffDiscountRequiresCustomer,
    reload: reloadMyCoupons,
  } = useMyRetailDiscountCoupons(branch?.id, saleDiscountCustomer);
  useEffect(() => {
    if (step === 'review') void reloadMyCoupons();
  }, [step, reloadMyCoupons]);
  useEffect(() => {
    if (customer.kind !== 'walkin') return;
    setCouponApplied(false);
    setCouponCode('');
    setDiscountPct('0');
    setCouponDiscountFlat(0);
    setCouponError('');
  }, [customer.kind]);
  const [couponError, setCouponError] = useState('');
  const [couponApplying, setCouponApplying] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const lookupDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRegisteredCustomerRef = useRef<SaleCustomer | null>(null);
  const lastSearchedDigits = useRef('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [transactionRef, setTransactionRef] = useState('');
  const [splitPay, setSplitPay] = useState(false);
  const [splitCash, setSplitCash] = useState('');
  const [splitUpi, setSplitUpi] = useState('');
  const [splitCard, setSplitCard] = useState('');

  const [printOverlay, setPrintOverlay] = useState<{
    visible: boolean;
    phase: SalePrintOverlayPhase;
    billNo?: string;
    amount: number;
    errorMessage?: string;
  }>({ visible: false, phase: 'printing', amount: 0 });

  const [bulk, setBulk] = useState<{
    variantId: string;
    title: string;
    qty: string;
    rate: string;
    productionBatchId?: string | null;
    stockCap: number;
  } | null>(null);
  const [lotPick, setLotPick] = useState<{
    product: CatalogProduct;
    lots: OutletLotOption[];
    mode: 'add' | 'bulk';
  } | null>(null);

  const kinds = useMemo(() => {
    const set = new Set(catalog.map((c) => c.productKind));
    return ['ALL', ...Array.from(set).sort()];
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = catalog.filter((p) => {
      if (favouritesOnly && !favoriteIds.has(p.variantId)) return false;
      if (kindFilter !== 'ALL' && p.productKind !== kindFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        Boolean(p.barcode?.includes(q)) ||
        Boolean(p.sku?.toLowerCase().includes(q))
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
  }, [catalog, search, kindFilter, favouritesOnly, favoriteIds, saleRank]);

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

  const cartQty = (variantId: string) =>
    cart.filter((c) => c.variantId === variantId).reduce((s, c) => s + c.qty, 0);

  const addProductWithLot = (product: CatalogProduct, lot?: OutletLotOption) => {
    const stockCap = lot?.quantityRemaining ?? product.stock;
    if (stockCap <= 0) return;
    const lotNo = resolveLotCode(lot?.batchNo, lot?.lotNo) || product.lotNo;
    const expiryDate = lot?.expiryDate ?? product.expiryDate;
    const productionBatchId = lot?.productionBatchId ?? null;
    setCart((prev) => {
      const existing = prev.find(
        (c) =>
          c.variantId === product.variantId &&
          (c.productionBatchId ?? null) === (productionBatchId ?? null),
      );
      if (existing) {
        if (existing.qty >= stockCap) return prev;
        return prev.map((c) =>
          c.variantId === product.variantId && (c.productionBatchId ?? null) === (productionBatchId ?? null)
            ? { ...c, qty: c.qty + 1, lotNo, expiryDate, productionBatchId }
            : c,
        );
      }
      return [
        ...prev,
        {
          variantId: product.variantId,
          name: product.name,
          qty: 1,
          rate: product.rate,
          gst: product.gst,
          lotNo,
          expiryDate,
          productionBatchId,
        },
      ];
    });
  };

  const decrease = (variantId: string) => {
    setCart((prev) => {
      const idx = prev.findLastIndex((c) => c.variantId === variantId);
      if (idx < 0) return prev;
      const line = prev[idx];
      if (line.qty <= 1) return prev.filter((_, i) => i !== idx);
      return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty - 1 } : c));
    });
  };

  const openBulkForLine = (
    product: CatalogProduct,
    line?: CartLine,
    lot?: OutletLotOption,
  ) => {
    const productionBatchId = line?.productionBatchId ?? lot?.productionBatchId ?? null;
    const batchLabel = (
      resolveLotCode(lot?.batchNo, lot?.lotNo) ||
      resolveLotCode(line?.lotNo, null) ||
      ''
    ).trim();
    const stockCap = lot?.quantityRemaining ?? product.stock;
    setBulk({
      variantId: product.variantId,
      title: batchLabel ? `${product.name} · Batch ${batchLabel}` : product.name,
      qty: String(line?.qty ?? 1),
      rate: String(line?.rate ?? product.rate),
      productionBatchId,
      stockCap,
    });
  };

  const openBulk = (product: CatalogProduct) => {
    if (product.stock <= 0) return;
    const lots = (product.outletLots ?? []).filter(
      (l) => l.quantityRemaining > 0 && l.productionBatchId,
    );
    const cartLines = cart.filter((c) => c.variantId === product.variantId);
    if (lots.length > 1) {
      setLotPick({ product, lots, mode: 'bulk' });
      return;
    }
    const line = cartLines[0];
    openBulkForLine(product, line, lots[0]);
  };

  const saveBulk = () => {
    if (!bulk) return;
    const product = catalog.find((p) => p.variantId === bulk.variantId);
    if (!product || product.stock <= 0) return;
    const qty = Math.min(bulk.stockCap, Math.max(1, parseInt(bulk.qty, 10) || 1));
    const rate = Math.max(0, parseFloat(bulk.rate) || 0);
    const batchId = bulk.productionBatchId ?? null;
    setCart((prev) => {
      const prior = prev.find(
        (c) =>
          c.variantId === bulk.variantId && (c.productionBatchId ?? null) === batchId,
      );
      const rest = prev.filter(
        (c) =>
          !(
            c.variantId === bulk.variantId && (c.productionBatchId ?? null) === batchId
          ),
      );
      const lot =
        (product.outletLots ?? []).find((l) => l.productionBatchId === batchId) ?? undefined;
      return [
        ...rest,
        {
          variantId: bulk.variantId,
          name: product.name,
          qty,
          rate,
          gst: product.gst,
          lotNo: prior?.lotNo ?? resolveLotCode(lot?.batchNo, lot?.lotNo) ?? product.lotNo,
          expiryDate: prior?.expiryDate ?? lot?.expiryDate ?? product.expiryDate,
          productionBatchId: batchId,
        },
      ];
    });
    setBulk(null);
  };

  const totals = useMemo(() => {
    const discountInput =
      couponApplied && couponDiscountFlat > 0
        ? { mode: 'amount' as const, value: couponDiscountFlat }
        : { mode: 'percent' as const, value: parseFloat(discountPct) || 0 };
    return cartTotals(cart, couponApplied ? discountInput : { mode: 'percent', value: 0 }, gstTreatment);
  }, [cart, couponApplied, couponDiscountFlat, discountPct, gstTreatment]);

  const couponAppliedLabel = useMemo(() => {
    if (!couponApplied) return undefined;
    if (couponDiscountFlat > 0) return `${formatInr(couponDiscountFlat)} applied`;
    const pct = parseFloat(discountPct) || 0;
    return pct > 0 ? `${pct}% applied` : undefined;
  }, [couponApplied, couponDiscountFlat, discountPct]);
  const itemCount = cart.reduce((s, l) => s + l.qty, 0);

  const customerLabel =
    customer.mobile && customer.kind !== 'walkin'
      ? `${customer.name} · ${customer.mobile}`
      : customer.name;

  const branchDeskSales = mfgCanBranchSales(permissions);
  const counterStatusKnown =
    Boolean(counterPayload.todayCalendarDate) ||
    counterPayload.billingStatus !== 'NOT_OPENED' ||
    Boolean(counterPayload.pendingSettlement) ||
    (!counterGateLoading && managerDesk);
  /** Pending / stale block billing even while counter refresh is in flight (tab switch reload). */
  const billingBlocked =
    branchDeskSales && counterStatusKnown && !counterCanBill;

  const promptBillerDashboard = useCallback(() => {
    const ui = getBillerCounterUi(counterPayload, counterBlockReason);
    const body = ui.subtitle;
    Alert.alert('Complete on Dashboard', body, [
      { text: 'Go to Dashboard', onPress: () => navigateToBillerDashboardTab(navigation) },
      { text: 'OK', style: 'cancel' },
    ]);
  }, [counterBlockReason, counterPayload, navigation]);

  const tryAddOne = useCallback(
    (product: CatalogProduct) => {
      if (branchDeskSales && counterGateLoading && !counterStatusKnown) {
        Alert.alert('Please wait', 'Checking if today’s counter is open…');
        return;
      }
      if (branchDeskSales && !counterCanBill) {
        promptBillerDashboard();
        return;
      }
      const lots = (product.outletLots ?? []).filter(
        (l) => l.quantityRemaining > 0 && l.productionBatchId,
      );
      const uniqueBatches = new Set(lots.map((l) => l.productionBatchId));
      if (lots.length > 1 || uniqueBatches.size > 1) {
        setLotPick({ product, lots, mode: 'add' });
        return;
      }
      if (lots.length === 1) {
        addProductWithLot(product, lots[0]);
        return;
      }
      addProductWithLot(product, undefined);
    },
    [branchDeskSales, counterGateLoading, counterStatusKnown, counterCanBill, promptBillerDashboard],
  );

  const handleBarcodeScan = useCallback(
    (value: string) => {
      if (branchDeskSales && counterGateLoading && !counterStatusKnown) {
        Alert.alert('Please wait', 'Checking if today’s counter is open…');
        return;
      }
      if (branchDeskSales && !counterCanBill) {
        promptBillerDashboard();
        return;
      }

      const fg = resolveSaleFromFgLabelScan(catalog, value);
      if (fg) {
        const lot = fg.lot;
        if (lot && lot.quantityRemaining <= 0) {
          Alert.alert('Out of stock', 'This batch has no stock at the counter.');
          return;
        }
        const lots = (fg.product.outletLots ?? []).filter(
          (l) => l.quantityRemaining > 0 && l.productionBatchId,
        );
        if (!lot && lots.length > 1) {
          setLotPick({ product: fg.product, lots, mode: 'add' });
          return;
        }
        addProductWithLot(fg.product, lot ?? lots[0]);
        return;
      }

      setSearch(value.trim());
    },
    [
      branchDeskSales,
      counterGateLoading,
      counterStatusKnown,
      counterCanBill,
      promptBillerDashboard,
      catalog,
    ],
  );

  const tryOpenBulk = useCallback(
    (product: CatalogProduct) => {
      if (branchDeskSales && counterGateLoading && !counterStatusKnown) {
        Alert.alert('Please wait', 'Checking if today’s counter is open…');
        return;
      }
      if (branchDeskSales && !counterCanBill) {
        promptBillerDashboard();
        return;
      }
      openBulk(product);
    },
    [branchDeskSales, counterGateLoading, counterStatusKnown, counterCanBill, promptBillerDashboard],
  );

  const resetCustomerPicker = () => {
    setCustomer({ kind: 'walkin', name: 'Walk-in customer' });
    setNewName('');
    setFoundName(undefined);
    setSheetPhase('mobile');
    lastSearchedDigits.current = '';
    setMobile('');
  };

  const openCustomerSheet = () => {
    if (billingBlocked) {
      promptBillerDashboard();
      return;
    }
    resetCustomerPicker();
    setCustomerSheet(true);
  };

  const handleMobileChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 10);
    setMobile(digits);
    const len = digits.length;
    if (len < 10) {
      setSheetPhase('mobile');
      setFoundName(undefined);
      setNewName('');
      setLookupLoading(false);
      lastSearchedDigits.current = '';
      return;
    }
    if (digits !== lastSearchedDigits.current) {
      setSheetPhase('mobile');
      setFoundName(undefined);
      setNewName('');
    }
  };

  const lookupMobile = useCallback(async () => {
    const digits = mobile.replace(/\D/g, '').slice(-10);
    if (digits.length < 10) return;
    if (digits === lastSearchedDigits.current) return;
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
        const picked: SaleCustomer = {
          kind: 'existing',
          partnerId: String(match.id),
          name: String(match.displayName ?? ''),
          mobile: digits,
        };
        setCustomer(picked);
        lastRegisteredCustomerRef.current = picked;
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
    lookupDebounce.current = setTimeout(() => {
      void lookupMobile();
    }, 400);
    return () => {
      if (lookupDebounce.current) clearTimeout(lookupDebounce.current);
    };
  }, [mobile, customerSheet, lookupMobile]);

  const applyDiscountCode = async (codeOverride?: string) => {
    const raw = (codeOverride ?? couponCode).trim();
    if (!branch || !raw) return;
    if (codeOverride) setCouponCode(codeOverride);
    setCouponApplying(true);
    setCouponError('');
    try {
      const res = await manufacturingApi.validateRetailDiscountCode(branch.id, {
        code: raw,
        partnerId: customer.partnerId,
        customerMobile: mobile.replace(/\D/g, '').slice(-10) || customer.mobile,
      });
      const data = unwrapData<{
        discountPercent?: number;
        discountAmount?: number;
        code?: string;
      }>(res.data);
      const flat = Number(data.discountAmount ?? 0);
      const pct = Number(data.discountPercent ?? 0);
      if (flat <= 0 && pct <= 0) throw new Error('Invalid code');
      setCouponDiscountFlat(flat > 0 ? flat : 0);
      setDiscountPct(flat > 0 ? '0' : String(pct));
      setCouponApplied(true);
      if (data.code) setCouponCode(data.code);
    } catch (e) {
      setCouponApplied(false);
      setDiscountPct('0');
      setCouponDiscountFlat(0);
      if (e instanceof ApiError && e.status === 0) {
        setCouponError(
          `Network error — API not reachable (${API_BASE_URL}). On Mac: one pnpm dev:api only; phone: pnpm android:reverse or same Wi‑Fi.`,
        );
      } else {
        setCouponError(e instanceof Error ? e.message : 'Code not valid');
      }
    } finally {
      setCouponApplying(false);
    }
  };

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
      lastRegisteredCustomerRef.current = {
        kind: 'existing',
        partnerId: String(p.id),
        name: String(p.displayName ?? newName),
        mobile: digits,
      };
      setCustomerSheet(false);
      setStep('review');
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save customer');
    }
  };

  const resetAfterSale = useCallback(() => {
    setCart([]);
    setStep('items');
    setCustomer({ kind: 'walkin', name: 'Walk-in customer' });
    setMobile('');
    setFoundName(undefined);
    setSheetPhase('mobile');
    lastRegisteredCustomerRef.current = null;
    setCouponCode('');
    setCouponApplied(false);
    setDiscountPct('0');
    setCouponDiscountFlat(0);
    setPaymentMode('CASH');
    setTransactionRef('');
    setSplitPay(false);
    setSplitCash('');
    setSplitUpi('');
    setSplitCard('');
    setPrintOverlay({ visible: false, phase: 'printing', amount: 0 });
    if (!isManager) navigation.goBack();
  }, [isManager, navigation]);

  useEffect(() => {
    if (!printOverlay.visible || printOverlay.phase !== 'success') return;
    const t = setTimeout(() => resetAfterSale(), 1800);
    return () => clearTimeout(t);
  }, [printOverlay.visible, printOverlay.phase, resetAfterSale]);

  const createPendingUpiBill = useCallback(async (): Promise<{ billId: string } | null> => {
    if (!branch || !cart.length) return null;
    if (branchDeskSales && !counterCanBill) {
      promptBillerDashboard();
      return null;
    }
    try {
      const digits = customer.mobile ?? mobile.replace(/\D/g, '').slice(-10);
      const res = await manufacturingApi.createSupplyBill({
        retailBranchId: branch.id,
        partnerId: customer.partnerId,
        customerName: digits ? `${customer.name} (${digits})` : customer.name,
        customerMobile: digits || undefined,
        saleChannel: 'RETAIL_BRANCH',
        paymentMode: 'UPI',
        paymentAwaitingApproval: true,
        gstTreatment,
        discountCode: couponApplied ? couponCode.trim() : undefined,
        lines: cart.map((l) => ({
          tenantProductVariantId: l.variantId,
          productName: l.name,
          quantity: l.qty,
          rate: l.rate,
          uom: 'PCS',
          ...(l.productionBatchId ? { productionBatchId: l.productionBatchId } : {}),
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
  }, [
    branch,
    branchDeskSales,
    cart,
    counterCanBill,
    couponApplied,
    couponCode,
    customer,
    gstTreatment,
    mobile,
    promptBillerDashboard,
  ]);

  const complete = async (
    upiCollect?: import('../../features/payment-collect/UpiCashfreeCollectView').UpiCollectResult,
  ) => {
    if (!branch || !cart.length) return;
    if (branchDeskSales && !counterCanBill) {
      promptBillerDashboard();
      return;
    }
    setSaving(true);
    const saleTotal = totals.grandTotal;

    if (upiCollect?.kind === 'payment_link_paid') {
      try {
        const bill = upiCollect.apiPayload;
        const billNo = bill?.billNo != null ? String(bill.billNo) : upiCollect.billId;
        bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
        if (isBiller) void reloadCounterGate();
        if (!printerReady || !bill) {
          Alert.alert('Payment received', formatInr(saleTotal), [{ text: 'OK', onPress: resetAfterSale }]);
          return;
        }
        const printJob = printBranchBill(branch.id, bill);
        setPrintOverlay({ visible: true, phase: 'printing', billNo, amount: saleTotal });
        try {
          const timeout = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('Printer did not respond — bill is saved')), 28_000);
          });
          await Promise.race([printJob, timeout]);
          setPrintOverlay({ visible: true, phase: 'success', billNo, amount: saleTotal });
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Print failed';
          setPrintOverlay({
            visible: true,
            phase: 'error',
            billNo,
            amount: saleTotal,
            errorMessage: msg,
          });
        }
      } finally {
        setSaving(false);
      }
      return;
    }

    if (upiCollect?.kind === 'razorpay' && upiCollect.existingBillId) {
      try {
        const payAmount =
          splitPay && Number(splitUpi || 0) > 0
            ? Math.round(Number(splitUpi) * 100) / 100
            : saleTotal;
        const res = await manufacturingApi.recordBillPayment(upiCollect.existingBillId, {
          amount: payAmount,
          paymentMode: 'UPI',
          razorpayOrderId: upiCollect.razorpayOrderId,
          razorpayPaymentId: upiCollect.razorpayPaymentId,
          razorpaySignature: upiCollect.razorpaySignature,
        });
        const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
        const bill = data.bill;
        const billNo = bill?.billNo != null ? String(bill.billNo) : undefined;
        bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
        if (isBiller) void reloadCounterGate();
        if (!printerReady || !bill) {
          Alert.alert('UPI received', formatInr(saleTotal), [{ text: 'OK', onPress: resetAfterSale }]);
          return;
        }
        const printJob = printBranchBill(branch.id, bill);
        setPrintOverlay({ visible: true, phase: 'printing', billNo, amount: saleTotal });
        try {
          const timeout = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('Printer did not respond — bill is saved')), 28_000);
          });
          await Promise.race([printJob, timeout]);
          setPrintOverlay({ visible: true, phase: 'success', billNo, amount: saleTotal });
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Print failed';
          setPrintOverlay({
            visible: true,
            phase: 'error',
            billNo,
            amount: saleTotal,
            errorMessage: msg,
          });
        }
      } catch (e) {
        Alert.alert('Failed', e instanceof Error ? e.message : 'Could not confirm Razorpay on bill');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (upiCollect?.kind === 'manual' && upiCollect.existingBillId) {
      try {
        const payAmount =
          splitPay && Number(splitUpi || 0) > 0
            ? Math.round(Number(splitUpi) * 100) / 100
            : saleTotal;
        const res = await manufacturingApi.recordBillPayment(upiCollect.existingBillId, {
          amount: payAmount,
          paymentMode: 'UPI',
          transactionRef: upiCollect.transactionRef,
          documentUrl: upiCollect.documentUrl,
          documentName: upiCollect.documentName,
        });
        const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
        const bill = data.bill;
        const billNo = bill?.billNo != null ? String(bill.billNo) : undefined;
        bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
        if (isBiller) void reloadCounterGate();
        if (!printerReady || !bill) {
          Alert.alert('UPI recorded', formatInr(saleTotal), [{ text: 'OK', onPress: resetAfterSale }]);
          return;
        }
        const printJob = printBranchBill(branch.id, bill);
        setPrintOverlay({ visible: true, phase: 'printing', billNo, amount: saleTotal });
        try {
          const timeout = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('Printer did not respond — bill is saved')), 28_000);
          });
          await Promise.race([printJob, timeout]);
          setPrintOverlay({ visible: true, phase: 'success', billNo, amount: saleTotal });
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Print failed';
          setPrintOverlay({
            visible: true,
            phase: 'error',
            billNo,
            amount: saleTotal,
            errorMessage: msg,
          });
        }
      } catch (e) {
        Alert.alert('Failed', e instanceof Error ? e.message : 'Could not record UPI payment');
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      const digits = customer.mobile ?? mobile.replace(/\D/g, '').slice(-10);
      const payments = splitPay
        ? buildSplitPaymentsFromFields(splitCash, splitUpi, splitCard, saleTotal)
        : undefined;
      if (splitPay && (!payments?.length || payments.length < 2)) {
        Alert.alert('Split payment', 'Enter at least two modes (cash / UPI / card) that add up to the bill total.');
        setSaving(false);
        return;
      }

      const res = await manufacturingApi.createSupplyBill({
        retailBranchId: branch.id,
        partnerId: customer.partnerId,
        customerName: digits ? `${customer.name} (${digits})` : customer.name,
        customerMobile: digits || undefined,
        saleChannel: 'RETAIL_BRANCH',
        paymentMode: splitPay ? 'SPLIT' : paymentMode,
        payments,
        transactionRef:
          upiCollect?.kind === 'manual'
            ? upiCollect.transactionRef
            : !splitPay || Number(splitUpi) > 0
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
        discountCode: couponApplied ? couponCode.trim() : undefined,
        lines: cart.map((l) => ({
          tenantProductVariantId: l.variantId,
          productName: l.name,
          quantity: l.qty,
          rate: l.rate,
          uom: 'PCS',
          ...(l.productionBatchId ? { productionBatchId: l.productionBatchId } : {}),
        })),
      });
      const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
      const bill = data.bill;
      const billNo = bill?.billNo != null ? String(bill.billNo) : undefined;
      bumpAfterSale(cart.map((l) => ({ variantId: l.variantId, qty: l.qty })));
      if (isBiller) void reloadCounterGate();

      if (!printerReady || !bill) {
        Alert.alert('Sale complete', formatInr(saleTotal), [{ text: 'OK', onPress: resetAfterSale }]);
        return;
      }

      const printJob = printBranchBill(branch.id, bill);
      setPrintOverlay({ visible: true, phase: 'printing', billNo, amount: saleTotal });
      try {
        const timeout = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Printer did not respond — bill is saved')), 28_000);
        });
        await Promise.race([printJob, timeout]);
        setPrintOverlay({ visible: true, phase: 'success', billNo, amount: saleTotal });
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Print failed';
        setPrintOverlay({
          visible: true,
          phase: 'error',
          billNo,
          amount: saleTotal,
          errorMessage: msg,
        });
      }
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save bill');
    } finally {
      setSaving(false);
    }
  };

  const goBack = () => {
    if (step === 'payment') setStep('review');
    else if (step === 'review') setStep('items');
    else navigation.goBack();
  };

  const customerBottomSheet = (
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
  );

  if (stockLoading && catalog.length === 0) {
    return <LoadingState message="Loading products…" />;
  }

  if (branchDeskSales && counterGateLoading && !counterStatusKnown) {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <LoadingState message="Checking counter…" />
      </View>
    );
  }

  if (billingBlocked) {
    const settledToday =
      counterPayload.billingStatus === 'NOT_OPENED' && (counterPayload.shiftTotals?.billCount ?? 0) > 0;
    const blockShell = (child: React.ReactNode) => (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>{child}</SafeAreaView>
      </View>
    );
    if (counterBlockReason === 'pending_approval' || counterPayload.billingStatus === 'CLOSED_PENDING') {
      return blockShell(
        <ManagerHandoverPendingPanel
          branchName={branch?.name}
          pendingDate={counterPayload.pendingSettlementDate ?? counterPayload.businessDate}
          refreshing={counterGateLoading}
          onRefresh={() => void reloadCounterGate()}
          onGoDashboard={() => navigateToBillerDashboardTab(navigation)}
        />,
      );
    }
    if (counterBlockReason === 'stale_shift' || counterBlockReason === 'wrong_date') {
      return blockShell(
        <CounterClosedForTodayPanel
          variant="handover"
          onGoDashboard={() => navigation.navigate('BranchCounterHandover')}
        />,
      );
    }
    return blockShell(
      <CounterClosedForTodayPanel
        variant={settledToday ? 'closed' : 'not_started'}
        managerDesk={managerDesk}
        onGoDashboard={() => navigateToBillerDashboardTab(navigation)}
      />,
    );
  }

  if (step === 'review') {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <SaleStepChrome step={step} onBack={goBack} />
        <SaleReviewPanel
          customerLabel={customerLabel}
          cart={cart}
          couponApplying={couponApplying}
          couponError={couponError}
          couponApplied={couponApplied}
          couponAppliedLabel={couponAppliedLabel}
          myCoupons={myDiscountCoupons}
          onSelectMyCoupon={(code) => void applyDiscountCode(code)}
          onClearCoupon={() => {
            setCouponApplied(false);
            setCouponCode('');
            setDiscountPct('0');
            setCouponDiscountFlat(0);
            setCouponError('');
          }}
          staffDiscountRequiresCustomer={staffDiscountRequiresCustomer}
          subtotal={totals.subtotal}
          tax={totals.tax}
          discount={totals.discount}
          grandTotal={totals.grandTotal}
          onContinue={() => setStep('payment')}
          onChangeCustomer={() => {
            resetCustomerPicker();
            setCustomerSheet(true);
          }}
          immersive={saleOnBranchTab}
        />
        {customerBottomSheet}
      </View>
    );
  }

  if (step === 'payment') {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <SaleStepChrome step={step} onBack={goBack} />
        <SalePaymentPanel
          grandTotal={totals.grandTotal}
          mode={paymentMode}
          onModeChange={setPaymentMode}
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
          onComplete={(upi) => void complete(upi)}
          immersive={saleOnBranchTab}
          printerReady={printerReady}
          onPrinterSettings={() => navigation.navigate('PrinterSettings')}
          upiVpa={upiConfig.vpa}
          upiPayeeName={upiConfig.payeeName}
          branchLabel={branch?.name}
          retailBranchId={branch?.id}
          customerMobile={customer.mobile ?? mobile.replace(/\D/g, '').slice(-10)}
          customerName={customer.name}
          upiDynamicQrEnabled={upiDynamicQrEnabled}
          upiPaymentLinkEnabled={upiPaymentLinkEnabled}
          razorpayCheckoutEnabled={razorpayCheckoutEnabled}
          onCreatePendingUpiBill={createPendingUpiBill}
        />
        <SalePrintSlipOverlay
          visible={printOverlay.visible}
          phase={printOverlay.phase}
          billNo={printOverlay.billNo}
          amount={printOverlay.amount}
          errorMessage={printOverlay.errorMessage}
          onDismiss={resetAfterSale}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <SaleStepChrome
        step="items"
        onBack={saleOnBranchTab ? undefined : goBack}
        search={search}
        onSearchChange={setSearch}
        onScanPress={() => setScanOpen(true)}
      />
      {stockError ? (
        <Banner visible icon="alert-circle-outline" actions={[{ label: 'Retry', onPress: () => void reloadStock() }]}>
          {stockError}
        </Banner>
      ) : null}
      <BarcodeScannerModal
        visible={scanOpen}
        onClose={() => setScanOpen(false)}
        onScanned={handleBarcodeScan}
        title="Scan product or MRP label"
      />
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          marginBottom: spacing.xs,
        }}
      >
        <Chip
          selected={favouritesOnly}
          onPress={() => setFavouritesOnly((v) => !v)}
          compact
          icon={favouritesOnly ? 'star' : 'star-outline'}
        >
          Favourites{favoriteIds.size ? ` (${favoriteIds.size})` : ''}
        </Chip>
      </View>
      {kinds.length > 2 ? (
        <FlatList
          horizontal
          data={kinds}
          keyExtractor={(k) => k}
          showsHorizontalScrollIndicator={false}
          style={{ maxHeight: 44, marginBottom: spacing.xs }}
          contentContainerStyle={{ paddingHorizontal: spacing.md, gap: spacing.sm }}
          renderItem={({ item }) => (
            <Chip selected={kindFilter === item} onPress={() => setKindFilter(item)} compact>
              {item === 'ALL' ? 'All' : item.replace(/_/g, ' ')}
            </Chip>
          )}
        />
      ) : null}
      <FlatList
        data={filtered}
        keyExtractor={(p) => p.variantId}
        numColumns={2}
        columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: spacing.md }}
        contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: saleOnBranchTab ? 100 : 128 }}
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
          <View style={{ alignItems: 'center', paddingTop: 80, paddingHorizontal: spacing.xl, gap: spacing.sm }}>
            <Text variant="titleMedium" style={{ fontWeight: '700' }}>
              {favouritesOnly
                ? 'No favourite products yet'
                : search
                  ? 'No matching products'
                  : 'No stock in this branch'}
            </Text>
            <Text variant="bodySmall" style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant }}>
              {favouritesOnly
                ? 'Tap the star on any product card to pin it here for faster billing.'
                : search
                  ? 'Try a different name, SKU or barcode.'
                  : 'Products load from this branch’s company brands. If empty, check branch is mapped to Cofoods / legal entity on web, then pull to refresh.'}
            </Text>
          </View>
        }
        refreshing={stockLoading && catalog.length > 0}
        onRefresh={() => void reloadStock()}
        renderItem={({ item }) => (
          <SaleProductGridCard
            product={item}
            qty={cartQty(item.variantId)}
            lowStockThreshold={lowStockThreshold}
            onAdd={() => tryAddOne(item)}
            onRemove={() => decrease(item.variantId)}
            onLongPress={() => tryOpenBulk(item)}
            isFavorite={isFavorite(item.variantId)}
            onToggleFavorite={favScope ? () => toggleFavorite(item.variantId) : undefined}
          />
        )}
      />
      <SaleCartFooter
        itemCount={itemCount}
        total={totals.grandTotal}
        label={billingBlocked ? 'Finish setup on Dashboard' : 'Continue'}
        hint="Customer & bill review"
        onPress={openCustomerSheet}
        immersive={saleOnBranchTab}
      />
      {customerBottomSheet}
      <BulkEditModal
        visible={Boolean(bulk)}
        title={bulk?.title ?? ''}
        qty={bulk?.qty ?? '1'}
        rate={bulk?.rate ?? '0'}
        onQty={(v) => bulk && setBulk({ ...bulk, qty: v })}
        onRate={(v) => bulk && setBulk({ ...bulk, rate: v })}
        onClose={() => setBulk(null)}
        onSave={saveBulk}
      />
      <SaleOutletLotPicker
        visible={Boolean(lotPick)}
        productName={lotPick?.product.name ?? ''}
        lots={lotPick?.lots ?? []}
        title={lotPick?.mode === 'bulk' ? 'Select batch to update' : 'Select batch number'}
        onClose={() => setLotPick(null)}
        onSelect={(lot) => {
          if (!lotPick) return;
          if (lotPick.mode === 'bulk') {
            const line = cart.find(
              (c) =>
                c.variantId === lotPick.product.variantId &&
                (c.productionBatchId ?? null) === lot.productionBatchId,
            );
            openBulkForLine(lotPick.product, line, lot);
          } else {
            addProductWithLot(lotPick.product, lot);
          }
          setLotPick(null);
        }}
      />
    </View>
  );
}
