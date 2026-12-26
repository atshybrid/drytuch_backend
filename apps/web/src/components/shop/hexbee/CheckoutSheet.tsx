'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { storeApi } from '@/lib/api/store';
import type { StoreConfig } from '@/lib/api/types';
import { lookupPincodeDirect } from '@/lib/india/pincode';
import { openStoreCheckout } from '@/lib/store-checkout';
import { ApiError } from '@/lib/api/client';
import { cartLineKey, normalizeCartItems, useCart } from '@/store/cart';
import { computeTotals, inr, normaliseLine } from './cart-math';
import { HEXBEE_COUPON } from './hexbee-constants';
import { Icon } from './icons';
import { ProductImage } from './ProductImage';
import { Stepper } from './HexBeeProductGrid';

const HB_ADDR_KEY = 'hb_addr';
const COUPON_CODE = HEXBEE_COUPON.code;
const COUPON_PCT = HEXBEE_COUPON.percent;
const COUPON_MIN = HEXBEE_COUPON.min;

type Props = {
  open: boolean;
  onClose: () => void;
  store?: StoreConfig | null;
  pinDefault?: string;
  onPinSaved?: (pin: string) => void;
};

type PayMethod = 'upi' | 'card' | 'cod';

export function HexBeeCheckoutSheet({ open, onClose, store, pinDefault, onPinSaved }: Props) {
  const { items, setQty, clear } = useCart();
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponNote, setCouponNote] = useState('');
  const [payMethod, setPayMethod] = useState<PayMethod>('upi');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<{ orderNumber: string; name: string } | null>(null);

  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [city, setCity] = useState('');
  const [addr, setAddr] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [email, setEmail] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const cur = useCart.getState().items;
    const fixed = normalizeCartItems(cur);
    if (fixed.length !== cur.length) {
      useCart.setState({ items: fixed });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setSuccess(null);
    try {
      const saved = localStorage.getItem(HB_ADDR_KEY);
      if (saved) {
        const a = JSON.parse(saved) as {
          mobile?: string;
          name?: string;
          pin?: string;
          city?: string;
          addr?: string;
          email?: string;
          state?: string;
        };
        if (a.mobile) setMobile(a.mobile);
        if (a.name) setName(a.name);
        if (a.pin) setPin(a.pin);
        if (a.city) setCity(a.city);
        if (a.addr) setAddr(a.addr);
        if (a.email) setEmail(a.email);
        if (a.state) setStateName(a.state);
      } else if (pinDefault) {
        setPin(pinDefault);
      }
    } catch {
      /* ignore */
    }
  }, [open, pinDefault]);

  /** The shop's own delivery settings, the same numbers the API charges with. */
  const freeMin = Number(store?.freeShippingMin ?? 0);
  const flatFee = Number(store?.shippingFee ?? 0);

  const preview = useMemo(
    () =>
      computeTotals(items, {
        couponPct: coupon === COUPON_CODE ? COUPON_PCT : 0,
        couponMin: COUPON_MIN,
        freeAt: freeMin > 0 ? freeMin : Infinity,
        shipFee: flatFee,
      }),
    [items, coupon, freeMin, flatFee],
  );

  useEffect(() => {
    if (coupon === COUPON_CODE && preview.sub < COUPON_MIN) {
      setCoupon(null);
      setCouponNote(
        `HONEY10 removed — add ${inr(COUPON_MIN - preview.sub)} more to re-apply`,
      );
    }
  }, [coupon, preview.sub]);

  const { data: shipping } = useQuery({
    queryKey: ['hexbee-shipping', preview.sub, coupon, pin, stateName],
    queryFn: () =>
      storeApi.shipping(preview.sub, coupon ?? undefined, {
        pincode: pin.length === 6 ? pin : undefined,
        state: stateName,
      }),
    enabled: open && items.length > 0,
  });

  const payTotals = shipping?.paymentTotals;
  const payTotal = (payMethod === 'cod' ? payTotals?.cod : payTotals?.online) ?? shipping?.total ?? preview.total;
  const onlineOff = payMethod === 'cod' ? 0 : (payTotals?.onlineDiscount ?? 0);
  const codFee = payMethod === 'cod' ? (payTotals?.codSurcharge ?? 0) : 0;
  /** Cash orders pay this part online first; the API sets the amount. */
  const codNow = payMethod === 'cod' ? (payTotals?.codPrepayRequired ?? 0) : 0;
  const shipFee = shipping?.shippingFee ?? preview.ship;
  const couponDisc = shipping?.discountAmount ?? preview.disc;
  const productDisc = Math.max(0, preview.mrp - preview.sub);

  const shipProgress = freeMin > 0 ? Math.min(100, (preview.sub / freeMin) * 100) : 0;

  async function onPinInput(v: string) {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setPin(digits);
    if (digits.length < 6) {
      setPinMsg('');
      return;
    }
    const r = await lookupPincodeDirect(digits);
    if (r) {
      setPinMsg(`${r.city || r.district}, ${r.state}`);
      if (!city) setCity(r.city || r.district);
      if (r.state) setStateName(r.state);
    } else {
      setPinMsg('We could not find this pincode. Please check it.');
    }
    onPinSaved?.(digits);
  }

  function validate() {
    const okMobile = /^[6-9]\d{9}$/.test(mobile);
    const okName = name.trim().length >= 2;
    const okPin = /^\d{6}$/.test(pin);
    const okAddr = addr.trim().length >= 8;
    if (!okMobile || !okName || !okPin || !okAddr) {
      toast.error('Please complete delivery details');
      return false;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error('Enter a valid email for order updates');
      return false;
    }
    return true;
  }

  async function applyCoupon(code?: string) {
    const raw = (code ?? couponInput).trim().toUpperCase();
    if (!raw) {
      toast.error('Enter a coupon code');
      return;
    }
    if (raw === COUPON_CODE && preview.sub < COUPON_MIN) {
      toast.error(`Add ${inr(COUPON_MIN - preview.sub)} more to use ${COUPON_CODE}`);
      return;
    }
    try {
      const r = await storeApi.validateCoupon(raw, preview.sub);
      if (!r.valid) {
        toast.error('Coupon not valid');
        return;
      }
      setCoupon(raw);
      setCouponNote('');
      toast.success(`${raw} applied`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not check the coupon');
    }
  }

  async function pay() {
    if (!items.length || !validate()) return;
    setLoading(true);
    try {
      const orderPayload = {
        customerName: name.trim(),
        customerEmail: email.trim(),
        customerPhone: mobile,
        shippingAddress: addr.trim(),
        shippingCity: city.trim(),
        shippingState: stateName.trim(),
        shippingPincode: pin,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        couponCode: coupon,
      };

      localStorage.setItem(
        HB_ADDR_KEY,
        JSON.stringify({
          mobile,
          name: name.trim(),
          pin,
          city,
          addr: addr.trim(),
          email: email.trim(),
          state: stateName,
        }),
      );

      if (payMethod === 'cod') {
        if (!store?.codEnabled) {
          toast.error('Cash on delivery is not available');
          return;
        }
      }

      const created = await storeApi.createOrder({
        ...orderPayload,
        paymentMethod: payMethod === 'cod' ? 'COD' : 'ONLINE',
      });
      let order = created.order;
      if (payMethod === 'cod') {
        const first = order.codPrepayRequired ?? codNow;
        if (first <= 0) {
          setSuccess({ orderNumber: order.orderNumber, name: name.trim() });
          clear();
          setCoupon(null);
          return;
        }
        order = { ...order, total: first };
      }
      const result = await openStoreCheckout({
        order,
        brandName: store?.brandName || store?.name || 'HexBee',
        prefill: {
          name: name.trim(),
          email: email.trim(),
          contact: mobile,
        },
        productIds: items.map((i) => i.productId),
        cartItems: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      });
      if (result.ok) {
        setSuccess({ orderNumber: result.orderNumber, name: name.trim() });
        clear();
        setCoupon(null);
      } else if (result.reason !== 'dismissed') {
        toast.error(result.message ?? 'Payment failed');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Checkout failed');
    } finally {
      setLoading(false);
    }
  }

  const cartLines = useMemo(
    () =>
      items
        .map((it) => normaliseLine(it, cartLineKey(it)))
        .filter((l) => l.qty > 0),
    [items],
  );

  const sheetUi = (
    <>
      <div
        className={`hb-veil${open ? ' on' : ''}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        className={`hb-sheet hb-checkout${open ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Checkout"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="hb-sheet-top">
          <div className="hb-sheet-head">
            <h4>{success ? 'Order confirmed' : 'Checkout'}</h4>
            <button type="button" className="hb-x" onClick={onClose} aria-label="Close">
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
        <div className="hb-sheet-body">
          {!items.length && !success ? (
            <div className="empty">
              <h4>Your cart is empty</h4>
              <p>Add a jar and come back.</p>
              <button type="button" className="hb-btn" onClick={onClose}>
                Start shopping
              </button>
            </div>
          ) : null}

          {success ? (
            <div className="success">
              <svg className="hb-ok" viewBox="0 0 120 120" aria-hidden>
                <path d="M60 8l45 26v52l-45 26-45-26V34z" fill="#ffc21f" />
                <path className="tick" d="M38 61l15 15 30-32" fill="none" stroke="#24170a" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h4>Order placed</h4>
              <p>Thank you, {success.name.split(' ')[0]}.</p>
              <span className="oid">#{success.orderNumber}</span>
              <button type="button" className="hb-btn is-wide" onClick={onClose}>
                Continue shopping
              </button>
            </div>
          ) : items.length ? (
            <div id="cartMain">
              {freeMin > 0 ? (
                <div className={`shipbar${preview.sub >= freeMin ? ' done' : ''}`}>
                  <small>
                    {preview.sub >= freeMin ? 'Free delivery on this order' : `Add ${inr(freeMin - preview.sub)} more for free delivery`}
                  </small>
                  <div className="bar">
                    <i style={{ transform: `scaleX(${shipProgress / 100})` }} />
                  </div>
                </div>
              ) : null}

              <div className="ci-list">
                {cartLines.map((line) => {
                  const raw = items.find((i) => cartLineKey(i) === line.key);
                  if (!raw) return null;
                  return (
                    <div key={line.key} className="ci">
                      <div className="th">
                        <ProductImage src={raw.image} slug={raw.slug} kind={raw.hexbeeCat ?? 'honey'} alt="" />
                      </div>
                      <div className="nm">
                        <b>{line.name}</b>
                        {line.size ? <span>{line.size}</span> : null}
                        <em>{inr(line.price)}</em>
                      </div>
                      <Stepper qty={line.qty} max={raw.stock} onChange={(n) => setQty(line.key, n)} label={line.name} />
                    </div>
                  );
                })}
              </div>

              <div className="co-sec" id="couponSec">
                {coupon ? (
                  <div className="cp-on">
                    <span>{coupon} applied. You save {inr(couponDisc)}</span>
                    <button type="button" onClick={() => setCoupon(null)}>
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <h5>Coupon</h5>
                    <div className="cp-row">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="Enter coupon code"
                        aria-label="Coupon code"
                        autoComplete="off"
                      />
                      <button type="button" className="cp-apply" onClick={() => void applyCoupon()}>
                        Apply
                      </button>
                    </div>
                    <button
                      type="button"
                      className="cp-sug"
                      onClick={() => void applyCoupon(COUPON_CODE)}
                    >
                      <span>
                        <b>{COUPON_CODE}</b> {COUPON_PCT}% off above {inr(COUPON_MIN)}, up to {inr(HEXBEE_COUPON.max)}
                        {preview.sub < COUPON_MIN ? (
                          <>
                            <br />
                            <small>Add {inr(COUPON_MIN - preview.sub)} more to unlock</small>
                          </>
                        ) : null}
                      </span>
                      <b>Use</b>
                    </button>
                    {couponNote ? <div className="cp-note">{couponNote}</div> : null}
                  </>
                )}
              </div>

              <div className="co-sec" id="addrSec">
                <h5>
                  <span className="n">1</span>Delivery details
                </h5>
                <div className="field">
                  <label>Mobile number</label>
                  <div className="ph">
                    <span>+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                      autoComplete="tel-national"
                      placeholder="10-digit mobile"
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="you@email.com"
                  />
                </div>
                <div className="field">
                  <label>Full name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </div>
                <div className="row2">
                  <div className="field">
                    <label>Pincode</label>
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      value={pin}
                      onChange={(e) => void onPinInput(e.target.value)}
                      autoComplete="postal-code"
                    />
                  </div>
                  <div className="field">
                    <label>City</label>
                    <input value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />
                  </div>
                </div>
                {pinMsg ? <div className="pin-msg ok">{pinMsg}</div> : null}
                <div className="field">
                  <label>House no, street, area</label>
                  <textarea
                    rows={2}
                    value={addr}
                    onChange={(e) => setAddr(e.target.value)}
                    autoComplete="street-address"
                  />
                </div>
              </div>

              <div className="co-sec">
                <h5>
                  <span className="n">2</span>Payment
                </h5>
                <div className="pays">
                  {(
                    [
                      ['upi', 'UPI', 'Google Pay, PhonePe, Paytm'],
                      ['card', 'Credit / Debit card', 'Visa, Mastercard, RuPay'],
                      [
                        'cod',
                        'Cash on delivery',
                        payTotals?.codPrepayRequired
                          ? `${inr(payTotals.codPrepayRequired)} online now, the rest in cash`
                          : 'Pay at your door',
                      ],
                    ] as const
                  ).filter(([v]) => v !== 'cod' || store?.codEnabled).map(([v, title, sub]) => (
                    <label key={v} className="pay-opt">
                      <input
                        type="radio"
                        name="pay"
                        checked={payMethod === v}
                        onChange={() => setPayMethod(v)}
                      />
                      <span className="po">
                        <span>
                          <b>{title}</b>
                          <small>{sub}</small>
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="co-sec" id="billSec">
                <h5>Bill details</h5>
                <div className="bill">
                  <div>
                    <span>Item total</span>
                    <span>{inr(preview.mrp)}</span>
                  </div>
                  {productDisc > 0 ? (
                    <div className="dis">
                      <span>Product discount</span>
                      <span>−{inr(productDisc)}</span>
                    </div>
                  ) : null}
                  {couponDisc > 0 ? (
                    <div className="dis">
                      <span>Coupon {coupon}</span>
                      <span>−{inr(couponDisc)}</span>
                    </div>
                  ) : null}
                  <div>
                    <span>Delivery</span>
                    <span>{shipFee > 0 ? inr(shipFee) : 'FREE'}</span>
                  </div>
                  {onlineOff > 0 ? (
                    <div className="dis">
                      <span>Pay online discount</span>
                      <span>−{inr(onlineOff)}</span>
                    </div>
                  ) : null}
                  {codFee > 0 ? (
                    <div>
                      <span>Cash handling</span>
                      <span>{inr(codFee)}</span>
                    </div>
                  ) : null}
                  <div className="tot">
                    <span>To pay</span>
                    <span>{inr(payTotal)}</span>
                  </div>
                  {codNow > 0 ? (
                    <div>
                      <span>Pay online now</span>
                      <span>{inr(codNow)}</span>
                    </div>
                  ) : null}
                  {codNow > 0 ? (
                    <div>
                      <span>Cash at delivery</span>
                      <span>{inr(payTotals?.codBalanceAfterPrepay ?? payTotal - codNow)}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        {items.length && !success ? (
          <div className="hb-sheet-foot" id="cartFoot">
            <div className="pay-sum">
              <small>{codNow > 0 ? 'Pay now' : 'To pay'}</small>
              <b>{inr(codNow > 0 ? codNow : payTotal)}</b>
            </div>
            <button type="button" className="hb-btn" disabled={loading} onClick={() => void pay()}>
              {loading
                ? 'Processing…'
                : payMethod === 'cod'
                  ? 'Place order'
                  : 'Pay now'}
            </button>
          </div>
        ) : null}
      </aside>
    </>
  );

  if (!mounted) return null;
  return createPortal(sheetUi, document.body);
}
