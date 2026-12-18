'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Contact,
  LocateFixed,
  MapPin,
  Package,
  Phone,
  Sparkles,
  Tag,
  User,
  Zap,
  Banknote,
  Truck,
  CreditCard,
} from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { lookupPincodeDirect } from '@/lib/india/pincode';
import { useCart } from '@/store/cart';
import { useCustomer } from '@/store/customer';
import { formatInr, cn } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';
import { trackMetaInitiateCheckout } from '@/lib/meta-pixel-events';
import { getMetaAttributionCookies } from '@/lib/meta-attribution';
import { getVisitAttribution } from '@/lib/visit-attribution';
import { SafeImage } from '@/components/ui/safe-image';
import { GoogleSignInButton } from '@/components/shop/google-sign-in';
import { openStoreCheckout } from '@/lib/store-checkout';
import {
  canReusePendingCheckout,
  cartFingerprint,
  clearPendingCheckout,
  loadPendingCheckout,
  savePendingCheckout,
  type PendingCheckout,
} from '@/lib/pending-checkout';
import type { StoreOrder } from '@/lib/api/types';
import { themeIdForStore } from '@/lib/store-theme';

const STORAGE_KEY = 'gumasta_checkout_profile';

type Profile = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  landmark: string;
};

const emptyProfile: Profile = {
  customerName: '',
  customerEmail: '',
  customerPhone: '',
  shippingAddress: '',
  shippingCity: '',
  shippingState: '',
  shippingPincode: '',
  landmark: '',
};

type Step = 1 | 2;

async function lookupPincode(pin: string): Promise<{ city: string; state: string } | null> {
  const result = await lookupPincodeDirect(pin);
  if (!result) return null;
  return { city: result.city || result.district, state: result.state };
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function profileComplete(p: Profile): boolean {
  return (
    !!p.customerName.trim() &&
    /^[6-9]\d{9}$/.test(p.customerPhone) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.customerEmail) &&
    /^\d{6}$/.test(p.shippingPincode) &&
    !!p.shippingAddress.trim() &&
    !!p.shippingCity.trim() &&
    !!p.shippingState.trim()
  );
}

async function reverseGeocode(lat: number, lon: number): Promise<Partial<Profile> | null> {
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'json');
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lon));
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('zoom', '18');
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json', 'Accept-Language': 'en' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        house_number?: string;
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state?: string;
        postcode?: string;
      };
    };
    const a = data.address;
    if (!a) return null;
    const line = [a.house_number, a.road, a.neighbourhood || a.suburb]
      .filter(Boolean)
      .join(', ');
    return {
      shippingAddress: line || data.display_name?.split(',').slice(0, 2).join(',').trim() || '',
      shippingCity: a.city || a.town || a.village || a.county || '',
      shippingState: a.state || '',
      shippingPincode: (a.postcode || '').replace(/\D/g, '').slice(0, 6),
    };
  } catch {
    return null;
  }
}

type ContactPickerContact = {
  name?: string[];
  email?: string[];
  tel?: string[];
};

async function pickFromContacts(): Promise<Partial<Profile> | null> {
  const nav = navigator as Navigator & {
    contacts?: {
      select: (
        props: string[],
        opts?: { multiple?: boolean },
      ) => Promise<ContactPickerContact[]>;
    };
  };
  if (!nav.contacts?.select) return null;
  try {
    const [c] = await nav.contacts.select(['name', 'email', 'tel'], { multiple: false });
    if (!c) return null;
    return {
      customerName: c.name?.[0] ?? '',
      customerEmail: c.email?.[0] ?? '',
      customerPhone: normalizePhone(c.tel?.[0] ?? ''),
    };
  } catch {
    return null; // user cancelled
  }
}

type PaymentChoice = 'ONLINE' | 'COD';

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clear } = useCart();
  const cartTotal = subtotal();
  const [step, setStep] = useState<Step>(1);
  const [coupon, setCoupon] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [pinLoading, setPinLoading] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  /** GPS pin from "use my location" — dropped as soon as the address is edited by hand */
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [form, setForm] = useState<Profile>(emptyProfile);
  const [saved, setSaved] = useState<Profile | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [contactsOk, setContactsOk] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentChoice>('ONLINE');
  const [deliveryMethod, setDeliveryMethod] = useState<'STANDARD' | 'SAME_DAY'>('STANDARD');
  const customer = useCustomer((s) => s.customer);

  const fingerprint = useMemo(
    () =>
      `${cartFingerprint(items.map((i) => ({ productId: i.productId, quantity: i.quantity })))}|${deliveryMethod}`,
    [items, deliveryMethod],
  );

  useEffect(() => {
    setPendingCheckout(loadPendingCheckout());
  }, []);

  useEffect(() => {
    const pending = loadPendingCheckout();
    if (pending && pending.cartFingerprint !== fingerprint) {
      clearPendingCheckout();
      setPendingCheckout(null);
    }
  }, [fingerprint]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = { ...emptyProfile, ...JSON.parse(raw) } as Profile;
        setForm(parsed);
        if (profileComplete(parsed) || parsed.customerName || parsed.customerPhone) {
          setSaved(parsed);
        }
      }
    } catch {
      // ignore
    }
    const nav = navigator as Navigator & { contacts?: unknown };
    setContactsOk(typeof nav.contacts !== 'undefined');
    setHydrated(true);
  }, []);

  // Prefill from Google session
  useEffect(() => {
    if (!customer) return;
    setForm((f) => ({
      ...f,
      customerName: f.customerName || customer.name || '',
      customerEmail: customer.email || f.customerEmail,
      customerPhone: f.customerPhone || customer.phone || '',
    }));
  }, [customer]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  }, [form, hydrated]);

  const hasSavedQuick = useMemo(
    () => !!(saved && (saved.customerName || saved.customerPhone)),
    [saved],
  );
  const savedReady = useMemo(() => !!(saved && profileComplete(saved)), [saved]);

  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });
  const storeTheme = themeIdForStore(store);
  const isAmrShop = storeTheme === 'farm-mill';
  const isDecorShop = storeTheme === 'home-decor';
  const isHexBeeShop = storeTheme === 'hexbee';
  const isPremiumCheckout = isAmrShop || isDecorShop;

  useEffect(() => {
    if (isHexBeeShop) router.replace('/cart?checkout=1');
  }, [isHexBeeShop, router]);

  if (isHexBeeShop) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center text-sm text-muted">
        Opening checkout…
      </div>
    );
  }

  const { data: shipping, isFetching: shippingLoading } = useQuery({
    queryKey: [
      'shipping',
      cartTotal,
      appliedCoupon,
      form.shippingPincode,
      form.shippingState,
      items.map((i) => `${i.productId}:${i.quantity}`).join(','),
      deliveryMethod,
      pin?.lat,
      pin?.lng,
    ],
    queryFn: () =>
      storeApi.shipping(cartTotal, appliedCoupon, {
        pincode: form.shippingPincode.length === 6 ? form.shippingPincode : undefined,
        state: form.shippingState || undefined,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        deliveryMethod,
        address: form.shippingAddress.trim() || undefined,
        city: form.shippingCity.trim() || undefined,
        ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
      }),
    enabled: cartTotal > 0,
    placeholderData: (prev) => prev,
  });

  const sameDayOption = shipping?.deliveryOptions?.sameDay;
  const sameDayOffered = Boolean(sameDayOption?.enabled);
  const sameDaySelected = deliveryMethod === 'SAME_DAY';
  // Same-day not possible any more (pincode / cut-off) → fall back to standard.
  useEffect(() => {
    if (sameDaySelected && sameDayOption && !sameDayOption.available) setDeliveryMethod('STANDARD');
  }, [sameDaySelected, sameDayOption]);
  // Same-day is prepaid only.
  useEffect(() => {
    if (sameDaySelected && paymentMethod === 'COD') setPaymentMethod('ONLINE');
  }, [sameDaySelected, paymentMethod]);
  const codAvailable = Boolean(store?.codEnabled) && !sameDaySelected;

  // If India Post lookup failed, fill city/state from the courier's pincode data.
  useEffect(() => {
    const svc = shipping?.serviceability;
    if (!svc || svc.checkFailed || svc.pincode !== form.shippingPincode) return;
    if (form.shippingCity.trim() && form.shippingState.trim()) return;
    setForm((f) => ({
      ...f,
      shippingCity: f.shippingCity.trim() || svc.district || '',
      shippingState: f.shippingState.trim() || svc.stateName || '',
    }));
  }, [shipping?.serviceability, form.shippingPincode, form.shippingCity, form.shippingState]);

  const storeFeeFallback =
    store?.shippingFee != null && Number(store.shippingFee) > 0
      ? formatInr(Number(store.shippingFee))
      : 'Calculating…';

  const itemCount = useMemo(
    () => items.reduce((n, i) => n + i.quantity, 0),
    [items],
  );

  const initiateCheckoutTracked = useRef(false);

  useEffect(() => {
    if (!hydrated || items.length === 0 || initiateCheckoutTracked.current) return;
    initiateCheckoutTracked.current = true;
    trackMetaInitiateCheckout({
      productIds: items.map((i) => i.productId),
      items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      value: cartTotal,
      numItems: itemCount,
    });
  }, [hydrated, items, cartTotal, itemCount]);

  async function fillFromContacts() {
    const picked = await pickFromContacts();
    if (!picked) {
      if (!contactsOk) toast.message('Contacts not supported on this browser');
      return;
    }
    setForm((f) => ({
      ...f,
      ...(picked.customerName ? { customerName: picked.customerName } : {}),
      ...(picked.customerEmail ? { customerEmail: picked.customerEmail } : {}),
      ...(picked.customerPhone ? { customerPhone: picked.customerPhone } : {}),
    }));
    toast.success('Contact filled');
  }

  async function fillFromLocation() {
    if (!navigator.geolocation) {
      toast.error('Location not available on this device');
      return;
    }
    setLocLoading(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
        });
      });
      const geo = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      if (!geo) {
        toast.error('Could not read address from location');
        return;
      }
      setForm((f) => ({ ...f, ...geo }));
      setPin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      if (geo.shippingPincode && geo.shippingPincode.length === 6 && !geo.shippingCity) {
        const loc = await lookupPincode(geo.shippingPincode);
        if (loc) {
          setForm((f) => ({
            ...f,
            shippingCity: f.shippingCity || loc.city,
            shippingState: f.shippingState || loc.state,
          }));
        }
      }
      toast.success('Address filled from location');
    } catch {
      toast.error('Allow location access to autofill address');
    } finally {
      setLocLoading(false);
    }
  }

  function applySaved(andSkip = false) {
    if (!saved) return;
    setForm(saved);
    toast.success('Saved details loaded');
    if (andSkip && profileComplete(saved)) setStep(2);
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <h1 className="font-display text-3xl text-forest">Nothing to checkout</h1>
        <Link href="/products" className="mt-4 inline-block text-forest underline">
          Go shopping
        </Link>
      </div>
    );
  }

  function setField<K extends keyof Profile>(key: K, value: Profile[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    if (key === 'shippingAddress' || key === 'shippingCity' || key === 'shippingPincode') {
      setPin(null);
    }
  }

  async function onPincodeChange(value: string) {
    const pin = value.replace(/\D/g, '').slice(0, 6);
    setField('shippingPincode', pin);
    if (pin.length !== 6) return;
    setPinLoading(true);
    const loc = await lookupPincode(pin);
    setPinLoading(false);
    if (loc) {
      setForm((f) => ({
        ...f,
        shippingPincode: pin,
        shippingCity: loc.city,
        shippingState: loc.state,
      }));
      toast.success(`${loc.city}, ${loc.state}`);
    } else {
      toast.error('Pincode not found — enter city & state');
    }
  }

  async function applyCoupon() {
    try {
      const res = await storeApi.validateCoupon(coupon, cartTotal);
      setAppliedCoupon(res.code);
      toast.success(`Coupon applied — save ${formatInr(res.discountAmount)}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Invalid coupon');
    }
  }

  function validateStep(s: Step): boolean {
    if (s === 1) {
      if (!form.customerName.trim()) {
        toast.error('Enter your name');
        return false;
      }
      if (!/^[6-9]\d{9}$/.test(form.customerPhone)) {
        toast.error('Enter a valid 10-digit mobile');
        return false;
      }
      if (!form.customerEmail.trim()) {
        toast.error('Email needed for order updates');
        return false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail)) {
        toast.error('Enter a valid email');
        return false;
      }
      if (!/^\d{6}$/.test(form.shippingPincode)) {
        toast.error('Enter a valid 6-digit pincode');
        return false;
      }
      if (!form.shippingAddress.trim()) {
        toast.error('Enter house / street address');
        return false;
      }
      if (!form.shippingCity.trim() || !form.shippingState.trim()) {
        toast.error('City & state required');
        return false;
      }
      if (shippingLoading) {
        toast.message('Checking delivery for this pincode…');
        return false;
      }
      if (
        shipping?.delhiveryEnabled &&
        shipping.serviceability &&
        !shipping.serviceability.checkFailed &&
        !shipping.serviceability.serviceable
      ) {
        toast.error(`Delivery not available to pin ${form.shippingPincode}`);
        return false;
      }
      return true;
    }
    return true;
  }

  function goNext() {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(2, s + 1) as Step);
  }

  function goBack() {
    setStep((s) => Math.max(1, s - 1) as Step);
  }

  async function startPayment(
    order: Pick<StoreOrder, 'id' | 'orderNumber' | 'total'>,
  ): Promise<boolean> {
    const brandName = store?.brandName || store?.name || 'Store';
    const result = await openStoreCheckout({
      order,
      brandName,
      prefill: {
        name: form.customerName.trim(),
        email: form.customerEmail.trim(),
        contact: form.customerPhone,
      },
      productIds: items.map((i) => i.productId),
      cartItems: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    });

      if (result.ok) {
      clearPendingCheckout();
      setPendingCheckout(null);
      clear();
      toast.success('Payment successful! We will ship after packing.');
      router.push(
        `/track?orderNumber=${result.orderNumber}&email=${encodeURIComponent(form.customerEmail)}`,
      );
      return true;
    }

    if (result.reason === 'dismissed') {
      const pending: PendingCheckout = {
        orderId: order.id,
        orderNumber: order.orderNumber,
        total: order.total,
        email: form.customerEmail.trim(),
        cartFingerprint: fingerprint,
        createdAt: Date.now(),
      };
      savePendingCheckout(pending);
      setPendingCheckout(pending);
      toast.message('Payment cancelled. Your cart is saved — tap Pay again when ready.');
      return false;
    }

    toast.error(result.message || 'Payment could not be completed');
    return false;
  }

  async function onPay(e?: FormEvent) {
    e?.preventDefault();
    if (!validateStep(1) || !validateStep(2)) {
      setStep(1);
      return;
    }
    setLoading(true);
    try {
      const addressLine = form.landmark.trim()
        ? `${form.shippingAddress.trim()}, Near ${form.landmark.trim()}`
        : form.shippingAddress.trim();

      const customNotes = items
        .filter((i) => i.customization?.trim())
        .map((i) => `${i.name} ×${i.quantity}:\n${i.customization?.trim()}`)
        .join('\n\n');

      const email = form.customerEmail.trim();
      const metaAttribution = getMetaAttributionCookies();
      const orderPayload = {
        customerName: form.customerName.trim(),
        customerEmail: email,
        customerPhone: form.customerPhone,
        shippingAddress: addressLine,
        shippingCity: form.shippingCity.trim(),
        shippingState: form.shippingState.trim(),
        shippingPincode: form.shippingPincode,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        couponCode: appliedCoupon,
        deliveryMethod,
        ...(pin ? { shippingLat: pin.lat, shippingLng: pin.lng } : {}),
        ...metaAttribution,
        ...getVisitAttribution(),
        ...(customNotes ? { notes: customNotes } : {}),
      };

      if (paymentMethod === 'COD') {
        if (!codAvailable) {
          toast.error('Cash on Delivery is not available');
          return;
        }
        clearPendingCheckout();
        const created = await storeApi.createOrder({ ...orderPayload, paymentMethod: 'COD' });
        const placed = created.order;
        const prepay =
          placed.codPrepayRequired ??
          payTotals?.codPrepayRequired ??
          0;
        if (prepay <= 0) {
          toast.error('Could not calculate COD prepay — try again');
          return;
        }
        toast.message(
          `Pay ${formatInr(prepay)} online now (delivery fee or 5%). Balance in cash on delivery.`,
        );
        await startPayment({
          id: placed.id,
          orderNumber: placed.orderNumber,
          total: prepay,
        });
        return;
      }

      let order: StoreOrder;

      if (canReusePendingCheckout(pendingCheckout, email, fingerprint)) {
        order = {
          id: pendingCheckout!.orderId,
          orderNumber: pendingCheckout!.orderNumber,
          total: pendingCheckout!.total,
        } as StoreOrder;
      } else {
        const created = await storeApi.createOrder({
          ...orderPayload,
          paymentMethod: 'ONLINE',
        });
        order = created.order;
        const pending: PendingCheckout = {
          orderId: order.id,
          orderNumber: order.orderNumber,
          total: order.total,
          email,
          cartFingerprint: fingerprint,
          createdAt: Date.now(),
        };
        savePendingCheckout(pending);
        setPendingCheckout(pending);
      }

      await startPayment(order);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Checkout failed');
    } finally {
      setLoading(false);
    }
  }

  const payTotals = shipping?.paymentTotals;
  const codHandlingCharge =
    shipping?.codHandlingCharge ?? store?.codHandlingCharge ?? 50;
  const prepaidDiscount = shipping?.prepaidDiscount ?? store?.prepaidDiscount ?? 50;
  const checkoutTotal = payTotals
    ? paymentMethod === 'COD'
      ? payTotals.cod
      : payTotals.online
    : shipping?.total ?? cartTotal;

  const steps = [
    { n: 1 as Step, label: 'Details', icon: User },
    { n: 2 as Step, label: 'Pay', icon: Package },
  ];

  const inputClass =
    'w-full rounded-2xl border-0 bg-white px-4 py-3.5 text-[15px] shadow-sm outline-hidden ring-1 ring-forest/10 transition focus:ring-2 focus:ring-forest/30';

  const shellClass = isPremiumCheckout
    ? cn(isDecorShop ? 'nish-shop-shell' : 'amr-app-hero', 'relative min-h-[100dvh]')
    : '';
  const innerClass = isPremiumCheckout
    ? 'relative mx-auto max-w-lg px-4 py-5 pb-32 pt-[4.5rem] sm:max-w-xl sm:py-8 md:pb-10'
    : 'mx-auto max-w-lg px-4 py-5 pb-32 sm:max-w-xl sm:py-8 md:pb-10';

  return (
    <div className={shellClass}>
      {isAmrShop ? (
        <div className="amr-hero-mesh pointer-events-none absolute inset-0" aria-hidden />
      ) : null}
      {isDecorShop ? (
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_380px_at_0%_0%,rgba(139,115,85,0.07),transparent_55%)]"
          aria-hidden
        />
      ) : null}
      <div className={innerClass}>
      <div className="mb-5 flex items-center gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={goBack}
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-full active:scale-95',
              isPremiumCheckout
                ? 'border border-forest/12 bg-white/90 text-forest shadow-sm'
                : 'bg-meadow text-forest',
            )}
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
        ) : (
          <Link
            href={isPremiumCheckout ? '/cart' : '/products'}
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-full',
              isPremiumCheckout
                ? 'border border-ink/12 bg-white/90 text-ink shadow-sm'
                : 'bg-meadow text-forest',
            )}
            aria-label="Back to bag"
          >
            <ArrowLeft size={18} />
          </Link>
        )}
        <div>
          <h1 className={cn('text-lg font-bold', isDecorShop ? 'font-display text-ink' : 'text-forest')}>
            {isPremiumCheckout ? 'Checkout' : 'Quick checkout'}
          </h1>
          <p className="text-[12px] text-muted">
            Step {step} of 2 · {itemCount} item{itemCount === 1 ? '' : 's'} ·{' '}
            {formatInr(checkoutTotal)}
          </p>
        </div>
      </div>

      {/* Step pills */}
      <ol className="mb-6 flex gap-2">
        {steps.map(({ n, label, icon: Icon }) => {
          const done = step > n;
          const active = step === n;
          return (
            <li key={n} className="flex-1">
              <button
                type="button"
                onClick={() => {
                  if (n < step) setStep(n);
                  else if (n > step) {
                    for (let s = step; s < n; s++) {
                      if (!validateStep(s as Step)) return;
                    }
                    setStep(n);
                  }
                }}
                className={cn(
                  'flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-caption font-semibold transition',
                  active && 'bg-forest text-sand shadow-md shadow-forest/25',
                  done && !active && 'bg-meadow text-forest',
                  !active && !done && 'bg-white text-muted ring-1 ring-forest/10',
                )}
              >
                {done ? <Check size={14} /> : <Icon size={14} />}
                {label}
              </button>
            </li>
          );
        })}
      </ol>

      <form
        id="checkout-form"
        autoComplete="on"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 2) goNext();
          else void onPay();
        }}
      >
        {/* STEP 1 — You */}
        {step === 1 && (
          <section className="space-y-4">
            <div className="rounded-[1.35rem] bg-white p-4 shadow-sm ring-1 ring-forest/10">
              <p className="mb-3 text-[13px] font-semibold text-forest">
                Continue with Google
              </p>
              <GoogleSignInButton
                onSuccess={(c) => {
                  setForm((f) => ({
                    ...f,
                    customerName: c.name || f.customerName,
                    customerEmail: c.email,
                    customerPhone: c.phone || f.customerPhone,
                  }));
                }}
              />
              <p className="mt-2 text-center text-caption text-muted">
                Name and email fill automatically. Then add mobile and address.
              </p>
            </div>

            {(hasSavedQuick || contactsOk) && (
              <div className="flex flex-wrap gap-2">
                {savedReady && (
                  <button
                    type="button"
                    onClick={() => applySaved(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3.5 py-2 text-[12px] font-semibold text-sand active:scale-95"
                  >
                    <Zap size={13} />
                    Use saved · Pay
                  </button>
                )}
                {hasSavedQuick && !savedReady && (
                  <button
                    type="button"
                    onClick={() => applySaved(false)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-meadow px-3.5 py-2 text-[12px] font-semibold text-forest active:scale-95"
                  >
                    <Zap size={13} />
                    Fill saved details
                  </button>
                )}
                {contactsOk && (
                  <button
                    type="button"
                    onClick={() => void fillFromContacts()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-semibold text-forest ring-1 ring-forest/15 active:scale-95"
                  >
                    <Contact size={13} />
                    From contacts
                  </button>
                )}
              </div>
            )}

            {savedReady && (
              <button
                type="button"
                onClick={() => applySaved(true)}
                className="w-full rounded-[1.35rem] border border-forest/10 bg-white p-3.5 text-left shadow-sm active:bg-meadow/50"
              >
                <p className="text-caption font-semibold uppercase tracking-wide text-leaf">
                  Last delivery
                </p>
                <p className="mt-1 text-[14px] font-semibold text-forest">{saved!.customerName}</p>
                <p className="text-[12px] text-muted">
                  +91 {saved!.customerPhone} · {saved!.shippingCity} {saved!.shippingPincode}
                </p>
                <p className="mt-2 text-[12px] font-semibold text-leaf">Tap to skip to payment →</p>
              </button>
            )}

            <div className="rounded-[1.35rem] bg-meadow/70 p-4">
              <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-forest">
                <Sparkles size={14} className="text-leaf" />
                Autofill ready
              </p>
              <p className="mt-1 text-[12px] text-muted">
                Browser suggestions, saved details, or contacts — we keep it for next order.
              </p>
            </div>

            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-muted">
                <User size={13} /> Your name
              </span>
              <input
                required
                name="name"
                autoComplete="name"
                autoFocus
                value={form.customerName}
                onChange={(e) => setField('customerName', e.target.value)}
                placeholder="e.g. Ravi Kumar"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-muted">
                <Phone size={13} /> Mobile
              </span>
              <div className="flex overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-forest/10 focus-within:ring-2 focus-within:ring-forest/30">
                <span className="flex items-center bg-meadow px-3 text-sm font-semibold text-forest">
                  +91
                </span>
                <input
                  required
                  name="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  value={form.customerPhone}
                  onChange={(e) =>
                    setField('customerPhone', e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  placeholder="98765 43210"
                  className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-[15px] outline-hidden"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-muted">
                Email for order updates
              </span>
              <input
                required
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={form.customerEmail}
                onChange={(e) => setField('customerEmail', e.target.value)}
                placeholder="you@email.com"
                className={inputClass}
              />
            </label>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={locLoading}
                onClick={() => void fillFromLocation()}
                className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3.5 py-2 text-[12px] font-semibold text-sand active:scale-95 disabled:opacity-60"
              >
                <LocateFixed size={13} />
                {locLoading ? 'Locating…' : 'Use my location'}
              </button>
              {saved?.shippingPincode && (
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      shippingAddress: saved.shippingAddress,
                      shippingCity: saved.shippingCity,
                      shippingState: saved.shippingState,
                      shippingPincode: saved.shippingPincode,
                      landmark: saved.landmark,
                    }));
                    toast.success('Saved address filled');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-meadow px-3.5 py-2 text-[12px] font-semibold text-forest active:scale-95"
                >
                  <MapPin size={13} />
                  Last address
                </button>
              )}
            </div>

            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-muted">
                <MapPin size={13} /> Pincode
              </span>
              <input
                required
                name="postal-code"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                value={form.shippingPincode}
                onChange={(e) => void onPincodeChange(e.target.value)}
                placeholder="500034"
                className={inputClass}
              />
              <p className="mt-1.5 text-caption text-muted">
                {pinLoading
                  ? 'Finding city…'
                  : form.shippingCity
                    ? `${form.shippingCity}, ${form.shippingState}`
                    : 'City & state fill automatically from pincode'}
              </p>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium text-muted">City</span>
                <input
                  required
                  name="address-level2"
                  autoComplete="address-level2"
                  value={form.shippingCity}
                  onChange={(e) => setField('shippingCity', e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium text-muted">State</span>
                <input
                  required
                  name="address-level1"
                  autoComplete="address-level1"
                  value={form.shippingState}
                  onChange={(e) => setField('shippingState', e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-muted">
                House / flat / street
              </span>
              <textarea
                required
                name="street-address"
                rows={2}
                autoComplete="street-address"
                value={form.shippingAddress}
                onChange={(e) => setField('shippingAddress', e.target.value)}
                placeholder="Flat 12, Green Residency, Road No. 5"
                className={cn(inputClass, 'resize-none')}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-muted">
                Landmark <span className="text-muted/70">(optional)</span>
              </span>
              <input
                name="address-line2"
                autoComplete="address-line2"
                value={form.landmark}
                onChange={(e) => setField('landmark', e.target.value)}
                placeholder="Opposite bus stop / near temple"
                className={inputClass}
              />
            </label>
          </section>
        )}

        {/* STEP 2 — Review & pay */}
        {step === 2 && (
          <section className="space-y-4">
            {pendingCheckout &&
            paymentMethod === 'ONLINE' &&
            canReusePendingCheckout(pendingCheckout, form.customerEmail, fingerprint) ? (
              <div className="rounded-[1.35rem] border border-sun/30 bg-sun/10 px-4 py-3 text-sm text-forest">
                <p className="font-semibold">Unpaid order {pendingCheckout.orderNumber}</p>
                <p className="mt-1 text-[12px] text-muted">
                  Payment was not completed. Tap Pay below to retry — no duplicate order will be
                  created.
                </p>
              </div>
            ) : null}

            <div className="overflow-hidden rounded-[1.35rem] bg-white shadow-sm ring-1 ring-forest/10">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex w-full items-start gap-3 border-b border-forest/8 px-4 py-3.5 text-left active:bg-meadow/40"
              >
                <User size={16} className="mt-0.5 shrink-0 text-leaf" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-forest">{form.customerName}</p>
                  <p className="text-[12px] text-muted">
                    +91 {form.customerPhone} · {form.customerEmail}
                  </p>
                </div>
                <span className="text-caption font-semibold text-leaf">Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex w-full items-start gap-3 px-4 py-3.5 text-left active:bg-meadow/40"
              >
                <MapPin size={16} className="mt-0.5 shrink-0 text-leaf" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-forest">
                    {form.shippingCity}, {form.shippingPincode}
                  </p>
                  <p className="text-[12px] leading-snug text-muted">
                    {form.shippingAddress}
                    {form.landmark ? ` · Near ${form.landmark}` : ''}
                    <br />
                    {form.shippingState}
                  </p>
                </div>
                <span className="text-caption font-semibold text-leaf">Edit</span>
              </button>
            </div>

            {sameDayOffered ? (
              <div className="rounded-[1.35rem] bg-white p-4 shadow-sm ring-1 ring-forest/10">
                <p className="mb-3 text-[13px] font-semibold text-forest">Delivery</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod('STANDARD')}
                    aria-pressed={!sameDaySelected}
                    className={cn(
                      'flex flex-col gap-1 rounded-2xl border p-3 text-left transition',
                      !sameDaySelected
                        ? 'border-forest bg-meadow/50 ring-2 ring-forest/20'
                        : 'border-forest/15 bg-white',
                    )}
                  >
                    <span className="flex items-start gap-2">
                      <Package size={18} className="mt-0.5 shrink-0 text-forest" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-forest">Standard delivery</span>
                        <span className="mt-0.5 block text-[11px] text-muted">
                          Courier · 2–5 days{store?.codEnabled ? ' · COD available' : ''}
                        </span>
                      </span>
                      <span className="text-[13px] font-bold text-forest">
                        {shipping?.deliveryOptions
                          ? shipping.deliveryOptions.standard.fee > 0
                            ? formatInr(shipping.deliveryOptions.standard.fee)
                            : 'Free'
                          : '…'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!sameDayOption?.available}
                    onClick={() => setDeliveryMethod('SAME_DAY')}
                    aria-pressed={sameDaySelected}
                    className={cn(
                      'flex flex-col gap-1 rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60',
                      sameDaySelected
                        ? 'border-forest bg-meadow/50 ring-2 ring-forest/20'
                        : 'border-forest/15 bg-white',
                    )}
                  >
                    <span className="flex items-start gap-2">
                      <Truck size={18} className="mt-0.5 shrink-0 text-forest" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-forest">Same-day delivery</span>
                        <span className="mt-0.5 block text-[11px] text-muted">
                          {sameDayOption?.available
                            ? `${sameDayOption.etaLabel} · Prepaid only`
                            : sameDayOption?.reason || 'Not available'}
                        </span>
                      </span>
                      {sameDayOption?.available && sameDayOption.fee != null ? (
                        <span className="text-[13px] font-bold text-forest">
                          {sameDayOption.fee > 0 ? formatInr(sameDayOption.fee) : 'Free'}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </div>
                {sameDaySelected ? (
                  pin ? (
                    <p className="mt-2 text-[11px] text-muted">
                      Rider price is for your exact location.
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={locLoading}
                      onClick={() => void fillFromLocation()}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-meadow/60 px-3 py-1.5 text-[12px] font-semibold text-forest disabled:opacity-60"
                    >
                      <MapPin size={14} aria-hidden />
                      {locLoading ? 'Finding you…' : 'Use my location for the exact rider price'}
                    </button>
                  )
                ) : null}
              </div>
            ) : null}

            {codAvailable ? (
              <div className="rounded-[1.35rem] bg-white p-4 shadow-sm ring-1 ring-forest/10">
                <p className="mb-1 text-[13px] font-semibold text-forest">Choose payment</p>
                <p className="mb-3 text-[11px] text-muted">
                  Compare totals — online payment saves money & confirms instantly
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('ONLINE')}
                    className={cn(
                      'flex flex-col gap-1 rounded-2xl border p-3 text-left transition',
                      paymentMethod === 'ONLINE'
                        ? 'border-forest bg-meadow/50 ring-2 ring-forest/20'
                        : 'border-forest/15 bg-white',
                    )}
                  >
                    <span className="flex items-start gap-2">
                      <CreditCard size={18} className="mt-0.5 shrink-0 text-forest" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-forest">
                          Pay online
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted">
                          UPI · GPay · PhonePe · Paytm · Cards
                        </span>
                      </span>
                    </span>
                    {payTotals ? (
                      <span className="mt-2 rounded-lg bg-leaf/15 px-2 py-1 text-[12px] font-bold text-forest">
                        Pay online & save {formatInr(payTotals.onlineDiscount)} ·{' '}
                        {formatInr(payTotals.online)}
                      </span>
                    ) : prepaidDiscount > 0 ? (
                      <span className="mt-2 text-[11px] font-semibold text-leaf">
                        Save {formatInr(prepaidDiscount)} when you pay online
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COD')}
                    className={cn(
                      'flex flex-col gap-1 rounded-2xl border p-3 text-left transition',
                      paymentMethod === 'COD'
                        ? 'border-forest bg-meadow/50 ring-2 ring-forest/20'
                        : 'border-forest/15 bg-white',
                    )}
                  >
                    <span className="flex items-start gap-2">
                      <Banknote size={18} className="mt-0.5 shrink-0 text-forest" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-forest">
                          Cash on Delivery
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted">
                          Pay delivery charge (or 5% of net order if free ship) online · balance COD
                        </span>
                      </span>
                    </span>
                    {payTotals ? (
                      <span className="mt-2 rounded-lg bg-sun/15 px-2 py-1 text-[12px] font-bold text-forest">
                        Prepay {formatInr(payTotals.codPrepayRequired ?? 0)} online · COD total{' '}
                        {formatInr(payTotals.cod)}
                      </span>
                    ) : codHandlingCharge > 0 ? (
                      <span className="mt-2 text-[11px] font-semibold text-muted">
                        +{formatInr(codHandlingCharge)} handling charge applies
                      </span>
                    ) : null}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-muted">
                {sameDaySelected && store?.codEnabled
                  ? 'Same-day delivery is prepaid — pay securely via UPI, cards, GPay, PhonePe, Paytm. '
                  : 'Secure checkout via Razorpay — UPI, cards, GPay, PhonePe, Paytm'}
              </p>
            )}

            <ul className="space-y-2.5 rounded-[1.35rem] bg-white p-3 shadow-sm ring-1 ring-forest/10">
              {items.map((i) => (
                <li key={i.productId} className="flex items-center gap-3">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-sand-deep">
                    {i.image ? <SafeImage src={i.image} alt="" fill /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ink">{i.name}</p>
                    <p className="text-caption text-muted">Qty {i.quantity}</p>
                  </div>
                  <span className="text-[13px] font-semibold tabular-nums text-forest">
                    {formatInr(i.price * i.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag
                  size={14}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  placeholder="Coupon code"
                  className={cn(inputClass, 'pl-9')}
                />
              </div>
              <button
                type="button"
                onClick={applyCoupon}
                className="rounded-2xl bg-meadow px-4 text-sm font-semibold text-forest active:scale-95"
              >
                Apply
              </button>
            </div>

            <div className="space-y-2 rounded-[1.35rem] bg-forest-deep px-4 py-4 text-sand">
              <div className="flex justify-between text-[13px] text-sand/70">
                <span>Subtotal</span>
                <span>{formatInr(cartTotal)}</span>
              </div>
              {(shipping?.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-[13px] text-leaf-soft">
                  <span>Discount{shipping?.coupon?.code ? ` (${shipping.coupon.code})` : ''}</span>
                  <span>−{formatInr(shipping!.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[13px] text-sand/70">
                <span>{sameDaySelected ? 'Same-day delivery' : 'Delivery charges'}</span>
                <span>
                  {shippingLoading && !shipping
                    ? 'Calculating…'
                    : shipping
                      ? shipping.shippingFee === 0
                        ? shipping.shippingChargeMode === 'INCLUDED'
                          ? 'Included'
                          : 'Free'
                        : formatInr(shipping.shippingFee)
                      : storeFeeFallback}
                </span>
              </div>
              {shipping &&
              shipping.shippingFee > 0 &&
              (shipping.shippingDiscount ?? 0) > 0 ? (
                <p className="text-caption text-sand/50">
                  Base {formatInr(shipping.shippingBaseFee ?? shipping.flatFee)} − saved{' '}
                  {formatInr(shipping.shippingDiscount ?? 0)}
                </p>
              ) : null}
              {paymentMethod === 'ONLINE' && (payTotals?.onlineDiscount ?? prepaidDiscount) > 0 ? (
                <div className="flex justify-between text-[13px] text-leaf-soft">
                  <span>Online payment discount</span>
                  <span>−{formatInr(payTotals?.onlineDiscount ?? prepaidDiscount)}</span>
                </div>
              ) : null}
              {paymentMethod === 'COD' && (payTotals?.codSurcharge ?? codHandlingCharge) > 0 ? (
                <div className="flex justify-between text-[13px] text-sand/70">
                  <span>COD handling charge</span>
                  <span>+{formatInr(payTotals?.codSurcharge ?? codHandlingCharge)}</span>
                </div>
              ) : null}
              {shipping?.gst && shipping.gst.gstAmount > 0 ? (
                <>
                  <div className="flex justify-between text-[12px] text-sand/55">
                    <span>Taxable value</span>
                    <span>{formatInr(shipping.gst.taxableAmount)}</span>
                  </div>
                  {shipping.gst.cgstAmount > 0 ? (
                    <div className="flex justify-between text-[12px] text-sand/55">
                      <span>CGST ({(shipping.gst.percent / 2).toFixed(1)}%)</span>
                      <span>{formatInr(shipping.gst.cgstAmount)}</span>
                    </div>
                  ) : null}
                  {shipping.gst.sgstAmount > 0 ? (
                    <div className="flex justify-between text-[12px] text-sand/55">
                      <span>SGST ({(shipping.gst.percent / 2).toFixed(1)}%)</span>
                      <span>{formatInr(shipping.gst.sgstAmount)}</span>
                    </div>
                  ) : null}
                  {shipping.gst.igstAmount > 0 ? (
                    <div className="flex justify-between text-[12px] text-sand/55">
                      <span>IGST ({shipping.gst.percent}%)</span>
                      <span>{formatInr(shipping.gst.igstAmount)}</span>
                    </div>
                  ) : null}
                  <p className="text-caption text-sand/45">
                    GST included in product prices (breakup for invoice)
                  </p>
                </>
              ) : null}
              {shipping?.serviceability && form.shippingPincode.length === 6 ? (
                <p
                  className={cn(
                    'text-caption',
                    shipping.serviceability.checkFailed
                      ? 'text-sun'
                      : shipping.serviceability.serviceable
                        ? 'text-leaf-soft'
                        : 'text-sun',
                  )}
                >
                  {sameDaySelected && sameDayOption?.available
                    ? `Same-day by local rider · ${sameDayOption.etaLabel}.`
                    : shipping.serviceability.checkFailed
                    ? `We could not confirm delivery to ${form.shippingPincode} right now. You can still place the order.`
                    : shipping.serviceability.serviceable
                      ? shipping.rateSource === 'LIVE' && shipping.parcelWeightKg
                        ? `Delivers to ${shipping.serviceability.district || form.shippingPincode}. Courier charge for a ${shipping.parcelWeightKg} kg parcel.`
                        : `Delivers to ${shipping.serviceability.district || `pincode ${form.shippingPincode}`}.`
                      : `We can't deliver to ${form.shippingPincode} yet. Try another pincode.`}
                </p>
              ) : null}
              {shipping?.freeShippingMin &&
              shipping.shippingFee > 0 &&
              cartTotal < shipping.freeShippingMin ? (
                <p className="text-caption text-sand/50">
                  Free delivery above {formatInr(shipping.freeShippingMin)}
                </p>
              ) : null}
              <div className="flex justify-between border-t border-sand/15 pt-2 text-base font-bold">
                <span>Total</span>
                <span>{formatInr(checkoutTotal)}</span>
              </div>
            </div>
          </section>
        )}
      </form>

      {/* Sticky CTA */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t border-forest/10 bg-sand/95 px-4 py-3 backdrop-blur-xl"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto flex max-w-lg gap-2 sm:max-w-xl">
          {step < 2 ? (
            <button
              type="button"
              onClick={goNext}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-forest py-3.5 text-sm font-semibold text-sand active:scale-[0.98]"
            >
              Continue to payment
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={() => void onPay()}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-forest py-3.5 text-sm font-semibold text-sand active:scale-[0.98] disabled:opacity-50"
            >
              {loading
                ? 'Processing…'
                : paymentMethod === 'COD'
                  ? `Place COD order · ${formatInr(checkoutTotal)}`
                  : `Pay ${formatInr(checkoutTotal)}`}
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
