import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { ApiError } from '@gumasta/mobile-api';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { Press, T, inr } from '../../ui/pos-primitives';
import * as Haptics from '../pos/pos-haptics';

export type RazorpayCollectPaid = {
  kind: 'razorpay';
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
};

type Session = {
  orderId: string;
  amount: number;
  keyId: string;
  qrId?: string | null;
  qrImageUrl?: string | null;
  qrUrl?: string | null;
  paymentLinkId?: string | null;
  qrCollectMode?: 'upi_qr' | 'payment_link';
  qrUpiPayload?: string | null;
};

const QR_SIZE = Math.min(Dimensions.get('window').width - 40, 320);
const POLL_MS = 900;

export function RazorpayCollectView({
  retailBranchId,
  amountInr,
  customerName,
  customerMobile,
  onClose,
  onCollected,
  onFallbackManual,
}: {
  retailBranchId: string;
  amountInr: number;
  customerName?: string;
  customerMobile?: string;
  onClose: () => void;
  onCollected: (result: RazorpayCollectPaid) => void;
  onFallbackManual: (message?: string) => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [hint, setHint] = useState('Creating Razorpay QR…');
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const paidRef = useRef(false);
  const onCollectedRef = useRef(onCollected);
  const onFallbackManualRef = useRef(onFallbackManual);
  useEffect(() => {
    onCollectedRef.current = onCollected;
  }, [onCollected]);
  useEffect(() => {
    onFallbackManualRef.current = onFallbackManual;
  }, [onFallbackManual]);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const finish = useCallback(
    (paid: RazorpayCollectPaid) => {
      if (paidRef.current) return;
      paidRef.current = true;
      stopPoll();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onCollectedRef.current(paid);
    },
    [stopPoll],
  );

  const pollOnce = useCallback(async () => {
    if (!session?.orderId || paidRef.current) return;
    try {
      const res = await manufacturingApi.getRazorpayCollectOrderStatus(session.orderId, {
        paymentLinkId: session.paymentLinkId ?? undefined,
        qrId: session.qrId ?? undefined,
      });
      const st = unwrapData<{ paid?: boolean; paymentId?: string | null }>(res.data);
      if (st.paid && st.paymentId) {
        finish({
          kind: 'razorpay',
          razorpayOrderId: session.orderId,
          razorpayPaymentId: st.paymentId,
        });
      } else if (st.paid && !st.paymentId) {
        setHint('Payment received — confirming with Razorpay…');
      } else {
        setHint('Waiting for customer to pay…');
      }
    } catch {
      /* keep polling */
    }
  }, [finish, session]);

  const start = useCallback(async () => {
    setError('');
    setLoading(true);
    setHint('Creating Razorpay QR…');
    paidRef.current = false;
    try {
      const res = await manufacturingApi.createRazorpayCollectOrder({
        retailBranchId,
        amountInr,
        customerName,
        customerMobile,
      });
      const data = unwrapData<Session>(res.data);
      if (!data.orderId) throw new Error('Razorpay did not return an order');
      const hasRenderableQr =
        Boolean(data.qrImageUrl) ||
        Boolean(data.qrUpiPayload && String(data.qrUpiPayload).trim()) ||
        Boolean(data.qrUrl && String(data.qrUrl).trim().length > 0);
      if (!hasRenderableQr) {
        throw new Error('Razorpay did not return a QR. Check Razorpay keys on the API server.');
      }
      setSession({
        orderId: data.orderId,
        amount: data.amount,
        keyId: data.keyId,
        qrId: data.qrId,
        qrImageUrl: data.qrImageUrl,
        qrUrl: data.qrUrl,
        paymentLinkId: data.paymentLinkId,
        qrCollectMode: data.qrCollectMode,
        qrUpiPayload: (data as { qrUpiPayload?: string | null }).qrUpiPayload,
      });
      setHint(
        data.qrCollectMode === 'payment_link'
          ? 'Scan may open browser first — enable UPI QR Codes in Razorpay Dashboard for direct GPay open'
          : 'Ask customer to scan with GPay / PhonePe / any UPI app',
      );
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not start Razorpay';
      setError(msg);
      onFallbackManualRef.current(msg);
    } finally {
      setLoading(false);
    }
  }, [amountInr, customerMobile, customerName, retailBranchId]);

  useEffect(() => {
    void start();
    return () => stopPoll();
  }, [start, stopPoll]);

  useEffect(() => {
    if (!session?.orderId) return;
    stopPoll();
    void pollOnce();
    pollRef.current = setInterval(() => {
      void pollOnce();
    }, POLL_MS);
    return () => stopPoll();
  }, [session, pollOnce, stopPoll]);

  const requestClose = useCallback(() => {
    if (paidRef.current) {
      onClose();
      return;
    }
    Alert.alert(
      'UPI still waiting',
      'If the customer already paid, wait a few seconds for automatic confirmation. Going back now may leave a pending bill on the server.',
      [
        { text: 'Stay on QR', style: 'cancel' },
        { text: 'Go back anyway', style: 'destructive', onPress: onClose },
      ],
    );
  }, [onClose]);

  const qrImage = session?.qrImageUrl
    ? session.qrImageUrl.startsWith('data:') || session.qrImageUrl.startsWith('http')
      ? session.qrImageUrl
      : `data:image/png;base64,${session.qrImageUrl}`
    : null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Razorpay UPI · {inr(amountInr)}</Text>
      <Text style={styles.hint}>{hint}</Text>
      {loading ? <ActivityIndicator color={T.leaf} style={{ marginTop: 28 }} /> : null}
      {session?.qrUpiPayload ? (
        <View style={styles.qrBox}>
          <QRCode value={session.qrUpiPayload} size={QR_SIZE} backgroundColor="#fff" color={T.ink} />
        </View>
      ) : qrImage ? (
        <Image source={{ uri: qrImage }} style={styles.qrLarge} resizeMode="contain" />
      ) : session?.qrUrl && /^upi:/i.test(session.qrUrl) ? (
        <View style={styles.qrBox}>
          <QRCode value={session.qrUrl} size={QR_SIZE} backgroundColor="#fff" color={T.ink} />
        </View>
      ) : session?.qrCollectMode === 'payment_link' && session.qrUrl ? (
        <View style={styles.qrBox}>
          <QRCode value={session.qrUrl} size={QR_SIZE} backgroundColor="#fff" color={T.ink} />
          <Text style={[styles.hint, { marginTop: 12, textAlign: 'center' }]}>
            Opens Razorpay link — customer can pay in browser or UPI app.
          </Text>
        </View>
      ) : null}
      {error ? <Text style={styles.err}>{error}</Text> : null}
      {session ? (
        <Press onPress={() => void start()} style={styles.payBtn}>
          <Text style={styles.payTxt}>Refresh QR</Text>
        </Press>
      ) : null}
      <Pressable onPress={() => onFallbackManualRef.current()} style={{ marginTop: 16 }}>
        <Text style={styles.link}>Customer paid already? Use screenshot</Text>
      </Pressable>
      <Pressable onPress={requestClose} style={{ marginTop: 8 }}>
        <Text style={styles.linkMuted}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: T.bg, padding: 20 },
  title: { fontSize: 20, fontWeight: '800', color: T.ink },
  hint: { marginTop: 6, color: T.muted, fontSize: 13 },
  qrLarge: {
    width: QR_SIZE,
    height: QR_SIZE,
    alignSelf: 'center',
    marginTop: 20,
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  qr: { width: 260, height: 260, alignSelf: 'center', marginTop: 24, borderRadius: 16, backgroundColor: '#fff' },
  qrBox: {
    alignSelf: 'center',
    marginTop: 24,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#fff',
  },
  err: { marginTop: 12, color: T.bad, fontSize: 13 },
  payBtn: {
    marginTop: 20,
    backgroundColor: T.leaf,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  payTxt: { color: '#fff', fontWeight: '700' },
  link: { color: T.leaf, fontWeight: '600', textAlign: 'center' },
  linkMuted: { color: T.muted, textAlign: 'center' },
});
