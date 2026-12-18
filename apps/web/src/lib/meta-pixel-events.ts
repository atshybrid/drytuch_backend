declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: (...args: unknown[]) => void;
    __gumastaMetaPixelId?: string;
    gtag?: (...args: unknown[]) => void;
    /** "AW-…/label" for the Google Ads Purchase conversion, set by <GoogleAnalytics>. */
    __gumastaAdsSendTo?: string;
  }
}

type GaItem = { item_id: string; item_name?: string; price?: number; quantity?: number };

/** GA4 / Google Ads event; waits up to ~10 s for gtag.js like the Meta queue does. */
function gtagEvent(name: string, params: Record<string, unknown>, tries = 0) {
  if (typeof window === 'undefined') return;
  if (typeof window.gtag === 'function') {
    window.gtag('event', name, params);
    return;
  }
  if (tries < 40) setTimeout(() => gtagEvent(name, params, tries + 1), 250);
}

import { metaPurchaseEventId } from '@/lib/meta-attribution';

/** Set NEXT_PUBLIC_META_TEST_EVENT_CODE when testing in Events Manager → Test Events. */
export const META_TEST_EVENT_CODE =
  process.env.NEXT_PUBLIC_META_TEST_EVENT_CODE?.trim() || '';

type MetaProductPayload = {
  id: string;
  name: string;
  price: number;
  quantity?: number;
};

const pending: Array<() => void> = [];

/** Flush events queued before fbevents.js finished loading. */
export function flushMetaPixelQueue() {
  while (pending.length) {
    const fn = pending.shift();
    try {
      fn?.();
    } catch {
      /* ignore */
    }
  }
}

function metaProductId(id: string) {
  return id.trim();
}

function metaContents(item: MetaProductPayload) {
  const qty = item.quantity ?? 1;
  const id = metaProductId(item.id);
  return [{ id, quantity: qty }];
}

function whenFbqReady(run: () => void) {
  if (typeof window === 'undefined') return;
  if (typeof window.fbq === 'function') {
    run();
    return;
  }
  pending.push(run);
  let tries = 0;
  const tick = () => {
    tries += 1;
    if (typeof window.fbq === 'function') {
      flushMetaPixelQueue();
      return;
    }
    if (tries < 40) setTimeout(tick, 250);
  };
  setTimeout(tick, 100);
}

function fbqTrack(
  event: string,
  params?: Record<string, unknown>,
  eventID?: string,
) {
  whenFbqReady(() => {
    if (typeof window.fbq !== 'function') return;
    if (eventID) {
      window.fbq('track', event, params, { eventID });
      return;
    }
    window.fbq('track', event, params);
  });
}

function purchaseDedupeKey(orderId: string) {
  return `nc_meta_purchase_v4:${orderId}`;
}

function alreadyTrackedPurchase(orderId: string) {
  if (typeof window === 'undefined' || !orderId) return false;
  try {
    return window.localStorage.getItem(purchaseDedupeKey(orderId)) === '1';
  } catch {
    return false;
  }
}

function markPurchaseTracked(orderId: string) {
  try {
    window.localStorage.setItem(purchaseDedupeKey(orderId), '1');
  } catch {
    /* private mode */
  }
}

export function trackMetaViewContent(product: MetaProductPayload) {
  const id = metaProductId(product.id);
  gtagEvent('view_item', {
    currency: 'INR',
    value: product.price,
    items: [{ item_id: id, item_name: product.name, price: product.price, quantity: product.quantity ?? 1 }],
  });
  fbqTrack('ViewContent', {
    content_ids: [id],
    contents: metaContents(product),
    content_name: product.name,
    content_type: 'product',
    value: product.price,
    currency: 'INR',
  });
}

export function trackMetaAddToCart(item: {
  productId: string;
  name: string;
  price: number;
  quantity?: number;
}) {
  const qty = item.quantity ?? 1;
  const id = metaProductId(item.productId);
  gtagEvent('add_to_cart', {
    currency: 'INR',
    value: item.price * qty,
    items: [{ item_id: id, item_name: item.name, price: item.price, quantity: qty }],
  });
  fbqTrack('AddToCart', {
    content_ids: [id],
    contents: [{ id, quantity: qty }],
    content_name: item.name,
    content_type: 'product',
    value: item.price * qty,
    currency: 'INR',
    num_items: qty,
  });
}

export function trackMetaInitiateCheckout(cart: {
  productIds: string[];
  items?: Array<{ productId: string; quantity?: number }>;
  value: number;
  numItems: number;
}) {
  const ids = cart.productIds.map(metaProductId);
  const contents =
    cart.items?.map((i) => ({
      id: metaProductId(i.productId),
      quantity: i.quantity ?? 1,
    })) ?? ids.map((id) => ({ id, quantity: 1 }));

  gtagEvent('begin_checkout', {
    currency: 'INR',
    value: cart.value,
    items: contents.map((c): GaItem => ({ item_id: c.id, quantity: c.quantity })),
  });
  fbqTrack('InitiateCheckout', {
    content_ids: ids,
    contents,
    content_type: 'product',
    value: cart.value,
    currency: 'INR',
    num_items: cart.numItems,
  });
}

export function trackMetaPageView() {
  fbqTrack('PageView');
}

export function trackMetaPurchase(order: {
  value: number;
  productIds: string[];
  /** Order UUID — must match server CAPI event_id purchase_<id> */
  orderId?: string;
  items?: Array<{ productId: string; quantity?: number }>;
}) {
  const orderId = order.orderId?.trim() || '';
  if (orderId && alreadyTrackedPurchase(orderId)) return;

  const ids = order.productIds.map(metaProductId).filter(Boolean);
  const contents =
    order.items
      ?.map((i) => ({
        id: metaProductId(i.productId),
        quantity: i.quantity ?? 1,
      }))
      .filter((c) => c.id) ?? ids.map((id) => ({ id, quantity: 1 }));

  const value = Number(order.value);
  if (!Number.isFinite(value) || value <= 0) return;

  // Google: GA4 purchase + Google Ads conversion. transaction_id lets Google drop repeats.
  gtagEvent('purchase', {
    currency: 'INR',
    value,
    ...(orderId ? { transaction_id: orderId } : {}),
    items: contents.map((c): GaItem => ({ item_id: c.id, quantity: c.quantity })),
  });
  if (typeof window !== 'undefined' && window.__gumastaAdsSendTo) {
    gtagEvent('conversion', {
      send_to: window.__gumastaAdsSendTo,
      value,
      currency: 'INR',
      ...(orderId ? { transaction_id: orderId } : {}),
    });
  }

  const params: Record<string, unknown> = {
    content_ids: ids,
    contents,
    content_type: 'product',
    value,
    currency: 'INR',
    num_items: contents.reduce((s, c) => s + c.quantity, 0),
    ...(orderId ? { order_id: orderId } : {}),
  };
  const eventID = orderId ? metaPurchaseEventId(orderId) : undefined;
  const pixelId =
    typeof window !== 'undefined' ? window.__gumastaMetaPixelId : undefined;
  const eventData: Record<string, string> = {
    ...(eventID ? { eventID } : {}),
    ...(META_TEST_EVENT_CODE ? { test_event_code: META_TEST_EVENT_CODE } : {}),
  };

  whenFbqReady(() => {
    if (typeof window.fbq !== 'function') return;
    if (orderId && alreadyTrackedPurchase(orderId)) return;
    if (META_TEST_EVENT_CODE) {
      try {
        window.fbq('set', 'test_event_code', META_TEST_EVENT_CODE);
      } catch {
        /* older fbevents */
      }
    }
    if (pixelId) {
      window.fbq('trackSingle', pixelId, 'Purchase', params, eventData);
    } else {
      window.fbq('track', 'Purchase', params, eventData);
    }
    if (orderId) markPurchaseTracked(orderId);
  });
}
