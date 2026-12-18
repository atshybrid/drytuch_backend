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
import { HEXBEE_FREE_DELIVERY_MIN } from './hexbee-constants';
import { ProductImage } from './ProductImage';
import type { HexBeeArtKind } from './hexbee-art';

const HB_ADDR_KEY = 'hb_addr';
const COUPON_CODE = 'HONEY10';
const COUPON_PCT = 10;
const COUPON_MIN = 599;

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

  /** Marquee + checkout UX use ₹599; DB seed may still store a higher admin default. */
  const freeMin = HEXBEE_FREE_DELIVERY_MIN;

  const preview = useMemo(
    () =>
      computeTotals(items, {
        couponPct: coupon ? COUPON_PCT : 0,
        couponMin: COUPON_MIN,
        freeAt: freeMin,
      }),
    [items, coupon, freeMin],
  );

  useEffect(() => {
    if (coupon && preview.sub < COUPON_MIN) {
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

  const payTotal = shipping?.total ?? preview.total;
  const shipFee = shipping?.shippingFee ?? preview.ship;
  const couponDisc = shipping?.discountAmount ?? preview.disc;
  const productDisc = Math.max(0, preview.mrp - preview.sub);

  const shipProgress = Math.min(100, (preview.sub / freeMin) * 100);

  async function onPinInput(v: string) {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setPin(digits);
    if (digits.length < 6) {
      setPinMsg('');
      return;
    }
    const r = await lookupPincodeDirect(digits);
    if (r) {
      setPinMsg('✓ Delivery available');
      if (!city) setCity(r.city || r.district);
      if (r.state) setStateName(r.state);
    } else {
      setPinMsg('Delivery in 3–5 days');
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
    if (raw !== COUPON_CODE) {
      toast.error('Invalid coupon code');
      return;
    }
    if (preview.sub < COUPON_MIN) {
      toast.error(`Add ${inr(COUPON_MIN - preview.sub)} more to use ${COUPON_CODE}`);
      return;
    }
    try {
      const r = await storeApi.validateCoupon(COUPON_CODE, preview.sub);
      if (!r.valid) {
        toast.error('Coupon not valid');
        return;
      }
      setCoupon(COUPON_CODE);
      setCouponNote('');
      toast.success(`${COUPON_CODE} applied`);
    } catch {
      toast.error('Could not validate coupon');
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
        const created = await storeApi.createOrder({ ...orderPayload, paymentMethod: 'COD' });
        setSuccess({ orderNumber: created.order.orderNumber, name: name.trim() });
        clear();
        setCoupon(null);
        return;
      }

      const created = await storeApi.createOrder({ ...orderPayload, paymentMethod: 'ONLINE' });
      const order = created.order;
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
        className={`hb-overlay${open ? ' on' : ''}`}
        onClick={onClose}
        aria-hidden={!open}
        data-store-theme="hexbee"
      />
      <aside
        className={`sheet hexbee-checkout-drawer${open ? ' open' : ''}`}
        data-store-theme="hexbee"
        aria-label="Checkout"
        aria-hidden={!open}
      >
        <div className="sheet-top">
          <div className="grab" />
          <div className="sheet-head">
            <h4>{success ? 'Order confirmed' : 'Checkout'}</h4>
            <button type="button" className="x" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        </div>
        <div className="sheet-body">
          {!items.length && !success ? (
            <div className="empty">
              <h4>Your cart is empty</h4>
              <p>Fresh honey, ghee &amp; oils are waiting.</p>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Start shopping
              </button>
            </div>
          ) : null}

          {success ? (
            <div className="success">
              <svg className="ok-hex" viewBox="0 0 120 120">
                <path
                  className="hx"
                  d="M60 8l45 26v52l-45 26-45-26V34z"
                  fill="#FFF4DA"
                  stroke="#F4A916"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
                <path
                  className="tick"
                  d="M40 62l14 14 28-30"
                  fill="none"
                  stroke="#2F8F46"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <h4>Order placed! 🎉</h4>
              <p>Thank you, {success.name.split(' ')[0]}.</p>
              <span className="oid">#{success.orderNumber}</span>
              <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={onClose}>
                Continue shopping
              </button>
            </div>
          ) : items.length ? (
            <div id="cartMain">
              <div
                className={`shipbar${preview.sub >= freeMin ? ' done' : ''}`}
              >
                <small>
                  {preview.sub >= freeMin
                    ? '🎉 Free delivery unlocked'
                    : `Add ${inr(Math.max(0, freeMin - preview.sub))} for free delivery`}
                </small>
                <div className="bar">
                  <i style={{ width: `${shipProgress}%` }} />
                </div>
              </div>

              <div className="ci-list">
                {cartLines.map((line) => {
                  const raw = items.find((i) => cartLineKey(i) === line.key);
                  if (!raw) return null;
                  const cat = (raw.hexbeeCat ?? 'honey') as HexBeeArtKind;
                  return (
                    <div key={line.key} className="ci">
                      <div className="th">
                        <ProductImage
                          src={line.image}
                          alt={line.name}
                          category={cat}
                          variant="thumb"
                        />
                      </div>
                      <div className="nm">
                        <b>{line.name}</b>
                        {line.size ? <span>{line.size}</span> : null}
                        <em>{inr(line.price)}</em>
                      </div>
                      <div className="stepper">
                        <button
                          type="button"
                          aria-label="Remove one"
                          onClick={() => setQty(line.key, line.qty - 1)}
                        >
                          −
                        </button>
                        <b>{line.qty}</b>
                        <button
                          type="button"
                          aria-label="Add one"
                          onClick={() => setQty(line.key, line.qty + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="co-sec" id="couponSec">
                {coupon ? (
                  <div className="cp-on">
                    🏷️ {coupon} applied · you save {inr(couponDisc)}
                    <button type="button" onClick={() => setCoupon(null)}>
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <h5>🏷️ Coupons &amp; offers</h5>
                    <div className="cp-row">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="Enter coupon code"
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
                      <span>⬢</span>
                      <span>
                        <b>{COUPON_CODE}</b> · 10% off on orders above ₹599
                        {preview.sub < COUPON_MIN ? (
                          <>
                            <br />
                            <small>Add {inr(COUPON_MIN - preview.sub)} more to unlock</small>
                          </>
                        ) : null}
                      </span>
                      <b style={{ marginLeft: 'auto' }}>APPLY</b>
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
                      ['cod', 'Cash on delivery', 'Pay at your doorstep'],
                    ] as const
                  ).map(([v, title, sub]) => (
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
                    <span>{inr(preview.sub)}</span>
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
                  <div className="tot">
                    <span>To pay</span>
                    <span>{inr(payTotal)}</span>
                  </div>
                  {preview.save > 0 ? (
                    <div className="save">
                      <span>You save</span>
                      <span>{inr(preview.save)}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        {items.length && !success ? (
          <div className="sheet-foot" id="cartFoot">
            <div className="pay-sum">
              <small>To pay</small>
              <b>{inr(payTotal)}</b>
            </div>
            <button type="button" className="paybtn" disabled={loading} onClick={() => void pay()}>
              {loading
                ? 'Processing…'
                : payMethod === 'cod'
                  ? `Place order · ${inr(payTotal)}`
                  : `Proceed to pay ${inr(payTotal)}`}
            </button>
          </div>
        ) : null}
      </aside>
    </>
  );

  if (!mounted) return null;
  return createPortal(sheetUi, document.body);
}
