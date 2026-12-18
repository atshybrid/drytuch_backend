import React, { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { useRoute } from '@react-navigation/native';
import { ActionBar, Btn, Card, CardHeader, CountUp, Field, Icon, IconBtn, KV, NavHeader, Note, Pill, Press, Rise, Screen, Segmented, T } from '../components/ui';
import type { DelhiveryShipBody } from '../store/AppStore';
import { storeApi, USE_SAMPLE } from '../api/client';
import { ProductArt } from '../components/ProductArt';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { PICKUPS } from '../data/sample';
import { formatINR, initials, isFulfillmentPaid, orderMath, orderShortId, paymentBadge, queueOf, STATUS_LABEL, stepsDone } from '../lib/orders';
import { maskMobile } from '../lib/roles';

type Tab = 'ful' | 'pay' | 'cus';

export default function OrderDetailScreen() {
  const { c } = useTheme();
  const { id } = useRoute<any>().params;
  const app = useApp();
  const o = app.orders.find((x) => x.id === id)!;
  const [tab, setTab] = useState<Tab>('ful');
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelAsk, setCancelAsk] = useState(false);
  const [shipBody, setShipBody] = useState<DelhiveryShipBody>({
    weightKg: 0.5,
    lengthCm: 25,
    widthCm: 15,
    heightCm: 10,
    shippingMode: 'Surface',
  });
  if (!o) return null;
  const m = orderMath(o, app.products);
  const q = queueOf(o);
  const can = app.can;
  const copy = async (v: string) => { await Clipboard.setStringAsync(v); app.showToast(`Copied ${v}`); };

  const run = async (key: string, fn: () => Promise<void> | void, msg: string) => {
    setBusy(key);
    try { await fn(); app.showToast(msg); } finally { setBusy(null); }
  };
  const fulfill = () =>
    run('fulfill', async () => {
      await app.fulfill(o.id, shipBody);
    }, 'AWB created · pickup requested');

  const canCancelPending =
    o.status !== 'CANCELLED' &&
    o.status !== 'DELIVERED' &&
    o.status !== 'SHIPPED' &&
    !o.awb &&
    (q === 'unpaid' || o.status === 'PENDING');

  let bar: React.ReactNode = null;
  if (cancelAsk) {
    bar = (
      <View style={{ flex: 1, gap: 10 }}>
        <T v="small" style={{ textAlign: 'center' }}>Cancel {orderShortId(o.id)}? Stock returns to catalog.</T>
        <View style={styles.btns}>
          <Btn title="Keep order" kind="secondary" small style={{ flex: 1 }} onPress={() => setCancelAsk(false)} />
          <Btn
            title="Cancel order"
            kind="danger"
            small
            style={{ flex: 1 }}
            loading={busy === 'cancel'}
            onPress={() =>
              run('cancel', async () => {
                await app.cancelOrder(o.id);
                setCancelAsk(false);
              }, 'Order cancelled · stock restored')
            }
          />
        </View>
      </View>
    );
  } else if (q === 'unpaid') {
    bar = (
      <View style={{ flex: 1, gap: 8 }}>
        <View style={styles.btns}>
          <Btn
            title={can('payments') ? 'Payment details' : 'Order items'}
            icon={can('payments') ? 'credit-card' : 'package'}
            kind="secondary"
            small
            style={{ flex: 1 }}
            onPress={() => setTab(can('payments') ? 'pay' : 'ful')}
          />
          {can('contact') ? (
            <Btn title="Prepay reminder" icon="message-circle" kind="ghost" small style={{ flex: 1 }} onPress={() => app.showToast('Prepay link queued on WhatsApp')} />
          ) : (
            <Btn title="Customer" icon="user" kind="ghost" small style={{ flex: 1 }} onPress={() => setTab('cus')} />
          )}
        </View>
        {canCancelPending ? (
          <Btn title="Cancel pending order" icon="x-circle" kind="danger" style={{ flex: 1 }} onPress={() => setCancelAsk(true)} />
        ) : null}
      </View>
    );
  } else if (q === 'pack') bar = <Btn title="Mark as packed" icon="package" style={{ flex: 1 }} onPress={() => run('s', () => app.updateOrder(o.id, { status: 'PROCESSING' }), 'Marked as packed · ready to ship')} />;
  else if (q === 'ready') bar = <Btn title={busy === 'fulfill' ? 'Creating AWB…' : 'One-click fulfill'} icon="truck" loading={busy === 'fulfill'} style={{ flex: 1 }} onPress={fulfill} />;
  else if (q === 'transit' && can('payments')) bar = <Btn title="Mark delivered" icon="check" style={{ flex: 1 }} onPress={() => run('s', () => app.updateOrder(o.id, { status: 'DELIVERED' }), 'Marked delivered')} />;
  else if (q === 'delivered' && o.paymentStatus === 'PARTIAL' && can('collect')) bar = <Btn title={`Collect COD ${formatINR(m.balance)}`} icon="dollar-sign" style={{ flex: 1 }} onPress={() => run('cod', () => app.collectCod(o.id), 'COD cash collected · order fully paid')} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen bottomPad={bar ? 120 : 40}>
        <NavHeader
          title={orderShortId(o.id)}
          subtitle={`${o.placedAgo === 'now' ? 'Just now' : o.placedAgo + ' ago'} · ${o.method === 'COD' ? 'Cash on delivery' : 'Prepaid online'} · tap copy for full ID`}
          right={<IconBtn name="copy" label="Copy full order ID" onPress={() => copy(o.id)} />}
        />
        <Rise style={[styles.sum, { backgroundColor: c.surface, borderColor: c.line }]}>
          <View style={{ flex: 1 }}>
            <T v="small">Order total</T>
            <CountUp to={m.total} v="h1" />
            <T v="small">{o.customer} · {o.city}</T>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6, maxWidth: '55%' }}>
            <Pill {...STATUS_LABEL[o.status]} />
            <Pill {...paymentBadge(o, m.balance, m.prepay)} />
          </View>
        </Rise>
        {o.status === 'CANCELLED'
          ? <Note tone="bad" icon="x-circle" title="Order cancelled" body={`Stock was restored. ${o.paymentStatus === 'FAILED' ? 'The Razorpay payment failed.' : o.paymentStatus === 'REFUNDED' ? 'Refund issued.' : 'No payment was captured.'}`} />
          : <Stepper done={stepsDone(o)} />}
        <Segmented items={can('payments') ? [{ key: 'ful', label: 'Fulfillment' }, { key: 'pay', label: 'Payment' }, { key: 'cus', label: 'Customer' }] : [{ key: 'ful', label: 'Fulfillment' }, { key: 'cus', label: 'Customer' }]} value={tab} onChange={setTab} />
        <Animated.View key={tab} entering={FadeIn.duration(250)}>
          {tab === 'ful' && (
            <Fulfillment
              id={o.id}
              shipBody={shipBody}
              onShipBodyChange={setShipBody}
              onFulfill={fulfill}
              busy={busy === 'fulfill'}
              copy={copy}
            />
          )}
          {tab === 'pay' && can('payments') && <Payment id={o.id} />}
          {tab === 'cus' && !can('contact') && (
            <Card>
              <View style={styles.cusH}>
                <View style={[styles.av, { backgroundColor: c.primarySoft }]}><T v="h3" color={c.primaryInk}>{initials(o.customer)}</T></View>
                <View><T v="bodyStrong" style={{ fontSize: 16 }}>{o.customer.split(' ')[0]}</T><T v="small">Ship to</T></View>
              </View>
              <View style={[styles.info, { borderTopColor: c.line }]}><Icon name="phone" size={18} color={c.muted} /><View style={{ flex: 1 }}><T v="small">Phone</T><T v="bodyStrong">{maskMobile(o.phone.replace(/\s/g, ''))}</T></View></View>
              <View style={[styles.info, { borderTopColor: c.line }]}>
                <Icon name="map-pin" size={18} color={c.muted} />
                <View style={{ flex: 1 }}><T v="small">Shipping address</T><T v="bodyStrong" selectable>{`${o.address}, ${o.city} ${o.pincode}`}</T></View>
                <Press onPress={() => copy(`${o.address}, ${o.city} ${o.pincode}`)} label="Copy address" style={[styles.mini, { backgroundColor: c.surface2 }]}><Icon name="copy" size={15} /></Press>
              </View>
              <Note tone="info" icon="shield" title="Contact details hidden" body="Packers see the delivery address only. Ask the order manager to call the customer." />
            </Card>
          )}
          {tab === 'cus' && can('contact') && (
            <Card>
              <View style={styles.cusH}>
                <View style={[styles.av, { backgroundColor: c.primarySoft }]}><T v="h3" color={c.primaryInk}>{initials(o.customer)}</T></View>
                <View><T v="bodyStrong" style={{ fontSize: 16 }}>{o.customer}</T><T v="small">{app.orders.filter((x) => x.customer === o.customer).length > 1 ? 'Repeat customer' : 'First order'}</T></View>
              </View>
              {[['phone', 'Phone', `+91 ${o.phone}`], ['mail', 'Email', o.email], ['map-pin', 'Shipping address', `${o.address}, ${o.city} ${o.pincode}`]].map(([ic, k, v]) => (
                <View key={k} style={[styles.info, { borderTopColor: c.line }]}>
                  <Icon name={ic as any} size={18} color={c.muted} />
                  <View style={{ flex: 1 }}><T v="small">{k}</T><T v="bodyStrong" selectable>{v}</T></View>
                  <Press onPress={() => copy(v)} label={`Copy ${k}`} style={[styles.mini, { backgroundColor: c.surface2 }]}><Icon name="copy" size={15} /></Press>
                </View>
              ))}
              <View style={styles.btns}>
                <Btn title="WhatsApp" icon="message-circle" small style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/91${o.phone.replace(/\s/g, '')}`)} />
                <Btn title="Call" icon="phone" kind="secondary" small style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:+91${o.phone.replace(/\s/g, '')}`)} />
              </View>
            </Card>
          )}
        </Animated.View>
      </Screen>
      {bar ? <ActionBar>{bar}</ActionBar> : null}
    </View>
  );
}

function Stepper({ done }: { done: number }) {
  const { c, fonts } = useTheme();
  const L = ['Payment', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(150, withTiming(Math.max(0, done - 1) / 4, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [done]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <Rise i={1} style={styles.stepper}>
      <View style={[styles.track, { backgroundColor: c.line }]}><Animated.View style={[{ height: 3, borderRadius: 3, backgroundColor: c.primary }, fill]} /></View>
      {L.map((l, i) => {
        const isDone = i < done, now = i === done;
        return (
          <View key={l} style={styles.step}>
            <View style={[styles.sdot, { backgroundColor: isDone ? c.primary : c.surface, borderColor: isDone || now ? c.primary : c.line },
              now ? { shadowColor: c.primary, shadowOpacity: 0.35, shadowRadius: 6, elevation: 3 } : null]}>
              {isDone ? <Icon name="check" size={13} color={c.onPrimary} /> : null}
            </View>
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: isDone || now ? c.text : c.muted }}>{l}</Text>
          </View>
        );
      })}
    </Rise>
  );
}

type PickupLoc = { id: string; name: string; isDefault?: boolean; sub?: string };

function Fulfillment({
  id,
  shipBody,
  onShipBodyChange,
  onFulfill,
  busy,
  copy,
}: {
  id: string;
  shipBody: DelhiveryShipBody;
  onShipBodyChange: Dispatch<SetStateAction<DelhiveryShipBody>>;
  onFulfill: () => void;
  busy: boolean;
  copy: (v: string) => void;
}) {
  const { c, fonts } = useTheme();
  const app = useApp();
  const o = app.orders.find((x) => x.id === id)!;
  const m = orderMath(o, app.products);
  const paid = isFulfillmentPaid(o);
  const [pickups, setPickups] = useState<PickupLoc[]>(
    USE_SAMPLE ? PICKUPS.map((p) => ({ id: p.key, name: p.name, sub: p.sub })) : [],
  );
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [shipBusy, setShipBusy] = useState<string | null>(null);

  const patchShip = (patch: Partial<DelhiveryShipBody>) =>
    onShipBodyChange({ ...shipBody, ...patch });

  const num = (key: keyof DelhiveryShipBody, raw: string, min: number) => {
    const n = parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(n) || n < min) return;
    patchShip({ [key]: n } as Partial<DelhiveryShipBody>);
  };

  useEffect(() => {
    if (USE_SAMPLE) return;
    let cancelled = false;
    void (async () => {
      try {
        const est = await storeApi.shipmentEstimate(id);
        if (cancelled) return;
        const pkg = est.package;
        if (pkg) {
          onShipBodyChange((prev) => ({
            ...prev,
            weightKg: pkg.weightKg,
            lengthCm: pkg.lengthCm,
            widthCm: pkg.widthCm,
            heightCm: pkg.heightCm,
          }));
        }
        const locs = est.pickupLocations ?? [];
        if (locs.length) {
          setPickups(locs.map((l) => ({ id: l.id, name: l.name, isDefault: l.isDefault })));
          const def = locs.find((l) => l.isDefault) ?? locs[0];
          if (!shipBody.pickupLocationId) patchShip({ pickupLocationId: def.id });
        } else {
          const alt = await storeApi.delhiveryLocations();
          const rows = (alt.locations ?? []) as Array<{ id: string; name: string; isDefault?: boolean }>;
          if (rows.length) {
            setPickups(rows.map((l) => ({ id: String(l.id), name: String(l.name), isDefault: l.isDefault })));
            const def = rows.find((l) => l.isDefault) ?? rows[0];
            if (!shipBody.pickupLocationId) patchShip({ pickupLocationId: String(def.id) });
          }
        }
      } catch (e) {
        if (!cancelled) setLoadErr(e instanceof Error ? e.message : 'Could not load shipping estimate');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per order
  }, [id]);

  const runShip = async (mode: 'awb' | 'pickup') => {
    const key = mode === 'awb' ? 'awb' : 'pickup';
    setShipBusy(key);
    try {
      if (mode === 'awb') {
        const awb = await app.shipDelhivery(id, shipBody);
        app.showToast(awb ? `AWB created · ${awb}` : 'Delhivery order created');
      } else {
        await app.requestDelhiveryPickup(id);
        app.showToast('Pickup requested with Delhivery');
      }
    } catch (e) {
      app.showToast(e instanceof Error ? e.message : 'Delhivery request failed');
    } finally {
      setShipBusy(null);
    }
  };
  return (
    <>
      <Card>
        <CardHeader title="Items" right={<T v="small">{o.items.length} line{o.items.length > 1 ? 's' : ''}</T>} />
        {o.items.map((it, i) => {
          const p = app.products.find((x) => x.id === it.productId)!;
          return (
            <View key={i} style={[styles.li, { borderTopColor: c.line, borderTopWidth: i ? 1 : 0 }]}>
              <View style={styles.thumb}><ProductArt p={p} /></View>
              <View style={{ flex: 1 }}><T v="bodyStrong">{p.name}</T><T v="small">Qty {it.qty} × {formatINR(p.price)}</T></View>
              <T v="bodyStrong">{formatINR(p.price * it.qty)}</T>
            </View>
          );
        })}
        {o.note ? <Note tone="info" icon="message-square" title="Customer note" body={o.note} /> : null}
      </Card>
      <Card>
        <CardHeader title="Package size (manual)" right={<T v="small">kg · cm</T>} />
        {loadErr ? <Note tone="bad" icon="alert-triangle" title="Estimate unavailable" body={loadErr} /> : null}
        <View style={styles.dimGrid}>
          <Field
            label="Weight (kg)"
            value={String(shipBody.weightKg ?? '')}
            onChangeText={(v) => num('weightKg', v, 0.1)}
            keyboardType="decimal-pad"
          />
          <Field
            label="Length (cm)"
            value={String(shipBody.lengthCm ?? '')}
            onChangeText={(v) => num('lengthCm', v, 1)}
            keyboardType="number-pad"
          />
          <Field
            label="Width (cm)"
            value={String(shipBody.widthCm ?? '')}
            onChangeText={(v) => num('widthCm', v, 1)}
            keyboardType="number-pad"
          />
          <Field
            label="Height (cm)"
            value={String(shipBody.heightCm ?? '')}
            onChangeText={(v) => num('heightCm', v, 1)}
            keyboardType="number-pad"
          />
        </View>
      </Card>
      {o.status !== 'CANCELLED' && (
        <Card>
          <View style={styles.dlHead}>
            <View style={[styles.dlLogo, { backgroundColor: c.text }]}><Icon name="truck" size={17} color={c.bg} /></View>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{o.awb ? 'Delhivery B2C' : 'Ship with Delhivery'}</T>
              <T v="small">{o.awb ? (o.method === 'COD' ? `COD manifest · collect ${formatINR(o.paymentStatus === 'PAID' ? 0 : m.balance)}` : 'Prepaid manifest') : `${o.pincode} · Prepaid & COD serviceable`}</T>
            </View>
            {o.awb ? <Pill {...STATUS_LABEL[o.status]} /> : null}
          </View>
          {o.awb ? (
            <>
              <View style={[styles.awb, { backgroundColor: c.surface2 }]}>
                <View><T v="small">AWB</T><T v="mono" style={{ fontSize: 15 }}>{o.awb}</T></View>
                <Press onPress={() => copy(o.awb!)} label="Copy AWB" style={[styles.mini, { backgroundColor: c.surface }]}><Icon name="copy" size={15} /></Press>
              </View>
              {[o.status === 'DELIVERED' && ['Delivered', 'Signed by customer · 2:14 PM'], ['In transit', `Hyderabad Gateway hub · ${o.city} next`], ['Picked up', `${PICKUPS[0].name} · 11:30 AM`], ['Manifest created', 'AWB generated · 10:02 AM']]
                .filter(Boolean).map((row, i) => {
                  const [t, s] = row as string[];
                  return (
                    <View key={t} style={styles.tl}>
                      <View style={[styles.tlDot, { backgroundColor: i === 0 ? c.primary : c.line }]} />
                      <View><T v="bodyStrong" style={{ fontSize: 13 }}>{t}</T><T v="small">{s}</T></View>
                    </View>
                  );
                })}
              <View style={styles.btns}>
                <Btn
                  title={shipBusy === 'pickup' ? 'Requesting…' : 'Request pickup'}
                  icon="truck"
                  kind="primary"
                  small
                  disabled={!paid}
                  loading={shipBusy === 'pickup'}
                  style={{ flex: 1 }}
                  onPress={() => void runShip('pickup')}
                />
                <Btn title="Label" icon="printer" kind="secondary" small style={{ flex: 1 }} onPress={() => app.showToast('Print label from web admin for now')} />
              </View>
            </>
          ) : (
            <>
              <T v="label" style={{ marginTop: 14, marginBottom: 8 }}>Pickup warehouse</T>
              {pickups.length === 0 ? (
                <Note tone="warn" icon="map-pin" title="No pickup location" body="Add warehouse in Settings → Shipping on web, then reload orders." />
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {pickups.map((p) => {
                    const sel = shipBody.pickupLocationId === p.id;
                    return (
                      <Press
                        key={p.id}
                        onPress={() => patchShip({ pickupLocationId: p.id })}
                        style={[
                          styles.opt,
                          {
                            borderColor: sel ? c.primary : c.line,
                            backgroundColor: sel ? c.primarySoft : c.surface,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12.5, color: sel ? c.primaryInk : c.text }}>
                          {p.name}
                        </Text>
                        {p.sub ? <T v="small" style={{ fontSize: 11 }}>{p.sub}</T> : null}
                      </Press>
                    );
                  })}
                </View>
              )}
              <T v="label" style={{ marginTop: 14 }}>Manifest mode</T>
              <Note tone={o.method === 'COD' ? 'warn' : 'info'} icon={o.method === 'COD' ? 'dollar-sign' : 'credit-card'}
                title={o.method === 'COD' ? `COD · collect ${formatINR(m.balance)}` : 'Prepaid'}
                body={o.method === 'COD' ? `Total ${formatINR(m.total)} minus ${formatINR(m.prepay)} prepaid online.` : 'Customer paid in full on Razorpay.'} />
              {!paid && <Note tone="bad" icon="alert-triangle" title="Don't ship yet" body={`Waiting for ${o.method === 'COD' ? 'the COD prepay' : 'online payment'}. Fulfill unlocks once it arrives.`} />}
              <View style={styles.btns}>
                <Btn
                  title={shipBusy === 'awb' ? 'Creating…' : 'Create order (AWB)'}
                  kind="secondary"
                  small
                  disabled={!paid || pickups.length === 0}
                  loading={shipBusy === 'awb'}
                  style={{ flex: 1 }}
                  onPress={() => void runShip('awb')}
                />
                <Btn
                  title="AWB + pickup"
                  icon="zap"
                  small
                  disabled={!paid || pickups.length === 0}
                  loading={busy}
                  style={{ flex: 1 }}
                  onPress={onFulfill}
                />
              </View>
            </>
          )}
        </Card>
      )}
    </>
  );
}

function Payment({ id }: { id: string }) {
  const app = useApp();
  const o = app.orders.find((x) => x.id === id)!;
  const m = orderMath(o, app.products);
  const [confirm, setConfirm] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const canRefund = app.can('refund') && isFulfillmentPaid(o) && !['CANCELLED', 'DELIVERED'].includes(o.status);
  const canCancelPending =
    o.status !== 'CANCELLED' && o.status !== 'DELIVERED' && o.status !== 'SHIPPED' && !o.awb && o.paymentStatus === 'PENDING';
  return (
    <>
      <Card>
        <CardHeader title="Payment" right={<Pill {...paymentBadge(o, m.balance, m.prepay)} />} />
        <KV k="Subtotal" v={formatINR(m.sub)} />
        <KV k="Shipping" v={m.ship ? formatINR(m.ship) : 'Free'} />
        <KV k="Order total" v={formatINR(m.total)} strong />
        {o.method === 'COD' && <>
          <KV k={`Prepaid online ${m.ship ? '(delivery fee)' : '(5%)'}`} v={o.paymentStatus === 'PENDING' ? 'Not received' : formatINR(m.prepay)} />
          <KV k="Balance at door" v={o.paymentStatus === 'PAID' ? 'Collected' : formatINR(m.balance)} />
        </>}
        {o.paymentStatus === 'PARTIAL' && app.can('collect') && <>
          <Note tone="warn" icon="dollar-sign" title={`COD prepay received · ${formatINR(m.balance)} due at door`} body="Delhivery collects the balance. Mark it collected once cash is remitted." />
          <Btn title="Mark COD cash collected" icon="check" kind={o.status === 'DELIVERED' ? 'primary' : 'ghost'} style={{ marginTop: 12 }}
            onPress={async () => { await app.collectCod(o.id); app.showToast('COD cash collected · order fully paid'); }} />
        </>}
        {o.paymentStatus === 'PENDING' && o.method === 'COD' && <>
          <Note tone="bad" icon="alert-triangle" title="Do not pack yet" body={`Customer has not paid the ${formatINR(m.prepay)} prepay online.`} />
          {app.can('contact') && <Btn title="Send prepay link on WhatsApp" icon="message-circle" kind="ghost" style={{ marginTop: 12 }} onPress={() => app.showToast('Prepay link queued on WhatsApp')} />}
        </>}
        {canCancelPending && (cancelConfirm ? (
          <Card style={{ marginTop: 14 }}>
            <T v="bodyStrong">Cancel {orderShortId(o.id)}?</T>
            <T v="small" style={{ marginTop: 6 }}>No payment was captured. Stock goes back on the shelf.</T>
            <View style={styles.btns}>
              <Btn title="Keep order" kind="secondary" small style={{ flex: 1 }} onPress={() => setCancelConfirm(false)} />
              <Btn title="Cancel order" kind="danger" small style={{ flex: 1 }} onPress={async () => {
                await app.cancelOrder(o.id);
                setCancelConfirm(false);
                app.showToast('Order cancelled · stock restored');
              }} />
            </View>
          </Card>
        ) : (
          <Btn title="Cancel pending order" icon="x-circle" kind="danger" style={{ marginTop: 14 }} onPress={() => setCancelConfirm(true)} />
        ))}
        {o.paymentStatus === 'PAID' && <Note tone="ok" icon="check-circle" title="Fully paid" body={o.method === 'COD' ? 'Prepay plus cash collected on delivery.' : 'Captured on Razorpay.'} />}
        {o.paymentStatus === 'FAILED' && <Note tone="bad" icon="alert-triangle" title="Razorpay payment failed" body="Customer can retry from the order email, or leave it cancelled." />}
      </Card>
      <Card>
        <CardHeader title="Razorpay" right={<AiBtn title="Look up" onPress={() => app.showToast('Payment status is up to date')} />} />
        <KV k="Payment ID" v={o.paymentStatus === 'PENDING' ? '—' : `pay_${o.id.slice(3, 8)}Qx${o.id.slice(-2)}`} />
        <KV k="State" v={({ PAID: 'Captured', PARTIAL: 'Captured (prepay)', PENDING: 'No attempt', FAILED: 'Failed', REFUNDED: 'Refunded' } as const)[o.paymentStatus]} />
      </Card>
      {canRefund && (confirm ? (
        <Card>
          <T v="bodyStrong">Refund {formatINR(o.paymentStatus === 'PARTIAL' ? m.prepay : m.total)} and cancel?</T>
          <T v="small" style={{ marginTop: 6 }}>Cancels the Delhivery AWB if one exists and puts the stock back.</T>
          <View style={styles.btns}>
            <Btn title="Keep order" kind="secondary" small style={{ flex: 1 }} onPress={() => setConfirm(false)} />
            <Btn title="Refund" kind="danger" small style={{ flex: 1 }} onPress={async () => { await app.refund(o.id); app.showToast('Refunded · stock restored'); }} />
          </View>
        </Card>
      ) : <Btn title="Refund and cancel order" kind="danger" style={{ marginTop: 12 }} onPress={() => setConfirm(true)} />)}
    </>
  );
}

const styles = StyleSheet.create({
  sum: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, padding: 16, borderRadius: 22, borderWidth: 1 },
  stepper: { flexDirection: 'row', marginTop: 18, marginBottom: 2 },
  track: { position: 'absolute', left: '10%', right: '10%', top: 12, height: 3, borderRadius: 3 },
  step: { flex: 1, alignItems: 'center', gap: 7 },
  sdot: { width: 27, height: 27, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  li: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  thumb: { width: 44, height: 44, borderRadius: 12, overflow: 'hidden' },
  dims: { flexDirection: 'row', gap: 8 },
  dimGrid: { gap: 10, marginTop: 4 },
  dim: { flex: 1, padding: 9, borderRadius: 12, gap: 2 },
  dlHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dlLogo: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  awb: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 14, marginTop: 12, marginBottom: 6 },
  tl: { flexDirection: 'row', gap: 12, paddingTop: 10 },
  tlDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  opt: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, gap: 2 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 14 },
  cusH: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  av: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, borderTopWidth: 1 },
  mini: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
