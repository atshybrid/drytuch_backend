'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { registerAdminWebPush } from '@/lib/admin-web-push';
import { formatInr } from '@/lib/utils';
import type { StoreOrder } from '@/lib/api/types';

const ENABLED_KEY = 'gumasta_admin_alerts_enabled';
const SOUND_KEY = 'gumasta_admin_alerts_sound';
const KNOWN_KEY = 'gumasta_admin_known_order_ids';

function readBool(key: string, fallback: boolean) {
  if (typeof window === 'undefined') return fallback;
  const v = localStorage.getItem(key);
  if (v === '0') return false;
  if (v === '1') return true;
  return fallback;
}

function writeBool(key: string, value: boolean) {
  localStorage.setItem(key, value ? '1' : '0');
}

function playChime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    void ctx.close();
  } catch {
    /* silent */
  }
}

function pushBrowser(title: string, body: string, tag: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  new Notification(title, { body, tag });
}

export function useAdminOrderAlerts() {
  const [enabled, setEnabledState] = useState(true);
  const [sound, setSoundState] = useState(true);
  const [browserOk, setBrowserOk] = useState(false);
  const knownIds = useRef<Set<string>>(new Set());
  const paymentById = useRef<Map<string, string>>(new Map());
  const bootstrapped = useRef(false);

  useEffect(() => {
    setEnabledState(readBool(ENABLED_KEY, true));
    setSoundState(readBool(SOUND_KEY, true));
    if (typeof Notification !== 'undefined') {
      setBrowserOk(Notification.permission === 'granted');
    }
    try {
      const raw = sessionStorage.getItem(KNOWN_KEY);
      if (raw) {
        const ids = JSON.parse(raw) as string[];
        ids.forEach((id) => knownIds.current.add(id));
        bootstrapped.current = knownIds.current.size > 0;
      }
    } catch {
      /* ignore */
    }
  }, []);

  const setEnabled = useCallback((v: boolean) => {
    setEnabledState(v);
    writeBool(ENABLED_KEY, v);
  }, []);

  const setSound = useCallback((v: boolean) => {
    setSoundState(v);
    writeBool(SOUND_KEY, v);
  }, []);

  const persistKnown = useCallback(() => {
    sessionStorage.setItem(KNOWN_KEY, JSON.stringify([...knownIds.current].slice(-200)));
  }, []);

  const notify = useCallback(
    (title: string, body: string, tag: string, chime = true) => {
      if (!enabled) return;
      toast.info(title, { description: body, duration: 9000 });
      pushBrowser(title, body, tag);
      if (sound && chime) playChime();
    },
    [enabled, sound],
  );

  const processOrders = useCallback(
    (list: StoreOrder[]) => {
      if (!list.length) return;

      if (!bootstrapped.current) {
        list.forEach((o) => {
          knownIds.current.add(o.id);
          paymentById.current.set(o.id, o.paymentStatus);
        });
        bootstrapped.current = true;
        persistKnown();
        return;
      }

      for (const o of list) {
        const prevPay = paymentById.current.get(o.id);
        paymentById.current.set(o.id, o.paymentStatus);

        if (!knownIds.current.has(o.id)) {
          knownIds.current.add(o.id);
          const paid = o.paymentStatus === 'PAID';
          notify(
            `New order · ${o.orderNumber}`,
            `${o.customerName} · ${formatInr(o.total)} · ${paid ? 'Paid' : 'Unpaid'}`,
            `new-${o.id}`,
          );
          continue;
        }

        if (prevPay && prevPay !== 'PAID' && o.paymentStatus === 'PAID') {
          notify(
            `Payment received · ${o.orderNumber}`,
            `${o.customerName} · ${formatInr(o.total)}`,
            `paid-${o.id}`,
          );
        }
      }
      persistKnown();
    },
    [notify, persistKnown],
  );

  const { data } = useQuery({
    queryKey: ['admin-order-alerts'],
    queryFn: () => adminApi.orders({ limit: 60 }),
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (data?.orders) processOrders(data.orders);
  }, [data?.orders, processOrders]);

  const orders = data?.orders ?? [];
  const unpaidCount = orders.filter((o) => o.paymentStatus !== 'PAID' && o.status !== 'CANCELLED').length;
  const toPackCount = orders.filter(
    (o) =>
      o.paymentStatus === 'PAID' &&
      !o.packageWeightKg &&
      o.status !== 'SHIPPED' &&
      o.status !== 'DELIVERED' &&
      o.status !== 'CANCELLED',
  ).length;

  async function enableBrowserNotifications() {
    if (typeof Notification === 'undefined') {
      toast.error('Notifications not supported in this browser');
      return false;
    }
    const p = await Notification.requestPermission();
    const ok = p === 'granted';
    setBrowserOk(ok);
    if (ok) {
      setEnabled(true);
      const pushOk = await registerAdminWebPush().catch(() => false);
      toast.success(
        pushOk
          ? 'Alerts enabled — notifications even when admin tab is closed'
          : 'Order alerts enabled — works on any admin page',
      );
    } else {
      toast.error('Allow notifications in browser settings');
    }
    return ok;
  }

  return {
    enabled,
    setEnabled,
    sound,
    setSound,
    browserOk,
    unpaidCount,
    toPackCount,
    enableBrowserNotifications,
  };
}
