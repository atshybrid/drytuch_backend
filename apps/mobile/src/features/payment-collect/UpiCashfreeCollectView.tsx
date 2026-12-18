/**
 * Full-screen Cashfree UPI: payment link + QR, dynamic order QR, or manual proof fallback.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@gumasta/mobile-api';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { usePosBillPaidSocket } from '../../hooks/use-pos-bill-paid-socket';
import { useUpiDynamicQrEnabled } from '../../hooks/use-upi-dynamic-qr-enabled';
import { ChevronLeft, Smartphone } from '../pos/pos-icons';
import { Press, T, inr } from '../../ui/pos-primitives';
import * as Haptics from '../pos/pos-haptics';
import { RazorpayCollectView } from './RazorpayCollectView';

export type UpiCollectResult =
  | {
      kind: 'razorpay';
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature?: string;
      /** Pending retail bill saved before QR — confirm via recordBillPayment, not createSupplyBill. */
      existingBillId?: string;
    }
  | { kind: 'cashfree'; cashfreeOrderId: string; legalEntityId?: string | null }
  | {
      kind: 'manual';
      transactionRef: string;
      documentUrl?: string;
      documentName?: string;
      /** Bill already saved (payment-link QR flow) — confirm UPI on this bill, do not create another. */
      existingBillId?: string;
    }
  | { kind: 'payment_link_paid'; billId: string; apiPayload?: Record<string, unknown> };

type QrPayload = {
  orderId: string;
  amountInr: number;
  qrBase64?: string | null;
  qrUrl?: string | null;
  legalEntityId?: string | null;
};

type LinkPayload = {
  linkId: string;
  linkUrl: string;
  linkQrBase64?: string | null;
  expiresInSeconds: number;
};

type Phase = 'loading' | 'qr' | 'link' | 'expired' | 'manual';

function formatCountdown(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function UpiCashfreeCollectView({
  retailBranchId,
  amountInr,
  customerMobile,
  customerName,
  supplyBillId,
  upiPaymentLinkEnabled = false,
  onClose,
  onCollected,
  dynamicQrEnabled = true,
  onMediaPickerActiveChange,
}: {
  retailBranchId: string;
  amountInr: number;
  customerMobile?: string;
  customerName?: string;
  /** Pending supply bill — required for Cashfree payment-link flow. */
  supplyBillId?: string;
  upiPaymentLinkEnabled?: boolean;
  onClose: () => void;
  onCollected: (result: UpiCollectResult) => void;
  dynamicQrEnabled?: boolean;
  /** Parent Modal must not dismiss while gallery/camera is open (Android). */
  onMediaPickerActiveChange?: (active: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const { razorpayCheckoutEnabled } = useUpiDynamicQrEnabled();
  const [razorpaySkipped, setRazorpaySkipped] = useState(false);
  const useRazorpay = razorpayCheckoutEnabled && !razorpaySkipped;
  const usePaymentLink = !useRazorpay && upiPaymentLinkEnabled && Boolean(supplyBillId?.trim());
  const useDynamicQr = !useRazorpay && !usePaymentLink && dynamicQrEnabled;

  const [phase, setPhase] = useState<Phase>(
    usePaymentLink || useDynamicQr ? 'loading' : 'manual',
  );
  const [qr, setQr] = useState<QrPayload | null>(null);
  const [link, setLink] = useState<LinkPayload | null>(null);
  const [linkExpiresAt, setLinkExpiresAt] = useState(0);
  const [countdownSec, setCountdownSec] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [manualExpanded, setManualExpanded] = useState(false);
  const [proofPreviewUri, setProofPreviewUri] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [statusHint, setStatusHint] = useState('Waiting for payment…');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const paidRef = useRef(false);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const finishPaid = useCallback(
    async (billId: string) => {
      if (paidRef.current) return;
      paidRef.current = true;
      stopPoll();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      let apiPayload: Record<string, unknown> | undefined;
      try {
        const res = await manufacturingApi.getSupplyBill(billId);
        const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
        apiPayload = data.bill;
      } catch {
        /* print may still work with bill id only */
      }
      onCollected({ kind: 'payment_link_paid', billId, apiPayload });
    },
    [onCollected, stopPoll],
  );

  usePosBillPaidSocket(usePaymentLink ? supplyBillId : null, (ev) => {
    void finishPaid(ev.billId);
  });

  const checkPaymentStatus = useCallback(
    async (billId: string) => {
      const res = await manufacturingApi.getPosPaymentStatus(billId);
      const data = unwrapData<{
        billStatus?: string;
        collect?: { status?: string } | null;
      }>(res.data);
      const st = String(data.billStatus ?? '').toUpperCase();
      const cst = String(data.collect?.status ?? '').toUpperCase();
      if (st === 'PAID' || cst === 'PAID') {
        await finishPaid(billId);
        return;
      }
      if (cst === 'EXPIRED') {
        setPhase('expired');
        setStatusHint('QR expired — regenerate to continue');
        stopPoll();
      }
    },
    [finishPaid, stopPoll],
  );

  const loadQr = useCallback(async () => {
    setPhase('loading');
    setLoadError('');
    try {
      const res = await manufacturingApi.createRetailCashfreeUpiQr({
        retailBranchId,
        amountInr,
        customerMobile,
        customerName,
      });
      const data = unwrapData<QrPayload>(res.data);
      if (!data.qrBase64) {
        throw new Error('Cashfree did not return a QR image — tap Refresh QR');
      }
      setQr(data);
      setPhase('qr');
      setStatusHint('Waiting for customer to pay');
    } catch (e) {
      const network =
        e instanceof ApiError && e.status === 0
          ? true
          : e instanceof Error && /network|fetch|reachable/i.test(e.message);
      let msg = e instanceof Error ? e.message : 'Could not load payment QR';
      if (/orders\/pay|order pay|not enabled|not approved|s2s/i.test(msg)) {
        msg =
          'Cashfree Order Pay (live scan QR) is not enabled on this merchant — keys are valid. Turn on Payment link + webhook in web Payment gateway (Step 1), or use manual UPI proof below. Email care@cashfree.com only if you need Order Pay.';
      } else if (/authentication failed/i.test(msg)) {
        msg = 'Payment gateway keys invalid. Fix keys on web under Payment Gateway.';
      }
      setLoadError(msg);
      setPhase('manual');
      setManualExpanded(true);
      setStatusHint(
        network
          ? 'Network error — use other UPI option below'
          : 'Cashfree QR unavailable — use other UPI option below',
      );
    }
  }, [amountInr, customerMobile, customerName, retailBranchId]);

  const loadPaymentLink = useCallback(async () => {
    const billId = supplyBillId?.trim();
    if (!billId) {
      if (dynamicQrEnabled) {
        void loadQr();
      } else {
        setLoadError('Pending bill missing for payment link. Close and tap UPI again.');
        setPhase('manual');
        setManualExpanded(true);
      }
      return;
    }
    setPhase('loading');
    setLoadError('');
    paidRef.current = false;
    try {
      const res = await manufacturingApi.createPosPaymentLink(billId);
      const data = unwrapData<{
        linkId: string;
        linkUrl: string;
        linkQrBase64?: string | null;
        expiresInSeconds?: number;
      }>(res.data);
      const ttl = data.expiresInSeconds ?? 15 * 60;
      setLink({
        linkId: data.linkId,
        linkUrl: data.linkUrl,
        linkQrBase64: data.linkQrBase64,
        expiresInSeconds: ttl,
      });
      setLinkExpiresAt(Date.now() + ttl * 1000);
      setCountdownSec(ttl);
      setPhase('link');
      setStatusHint('Scan QR · payment confirms automatically');
    } catch (e) {
      const network =
        e instanceof ApiError && e.status === 0
          ? true
          : e instanceof Error && /network|fetch|reachable/i.test(e.message);
      let msg = e instanceof Error ? e.message : 'Could not create payment link';
      if (/authentication failed/i.test(msg)) {
        msg = 'Payment gateway keys invalid. Fix keys on web under Payment Gateway.';
      }
      setLoadError(msg);
      setPhase('manual');
      setManualExpanded(true);
      setStatusHint('Payment link unavailable — use other UPI option below');
    }
  }, [dynamicQrEnabled, loadQr, onClose, supplyBillId]);

  useEffect(() => {
    if (useRazorpay) return;
    if (usePaymentLink) {
      void loadPaymentLink();
      return () => stopPoll();
    }
    if (useDynamicQr) {
      void loadQr();
      return () => stopPoll();
    }
    setPhase('manual');
    setManualExpanded(true);
    setStatusHint('Attach customer UPI success screenshot after they pay');
    return () => stopPoll();
  }, [useRazorpay, usePaymentLink, useDynamicQr, loadPaymentLink, loadQr, stopPoll]);

  useEffect(() => {
    if (phase !== 'link' || !supplyBillId?.trim()) return;
    stopPoll();
    pollRef.current = setInterval(() => {
      void checkPaymentStatus(supplyBillId.trim()).catch(() => {
        /* keep polling on transient errors */
      });
    }, 3000);
    return () => stopPoll();
  }, [phase, supplyBillId, checkPaymentStatus, stopPoll]);

  useEffect(() => {
    if (phase !== 'link' || !linkExpiresAt) return;
    const tick = () => {
      const left = Math.ceil((linkExpiresAt - Date.now()) / 1000);
      setCountdownSec(Math.max(0, left));
      if (left <= 0) {
        setPhase('expired');
        setStatusHint('QR expired — regenerate to continue');
        stopPoll();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase, linkExpiresAt, stopPoll]);

  useEffect(() => {
    if (phase !== 'qr' || !qr?.orderId) return;
    stopPoll();
    pollRef.current = setInterval(() => {
      void (async () => {
        try {
          const res = await manufacturingApi.getCashfreeOrderStatus(
            qr.orderId,
            qr.legalEntityId ?? undefined,
          );
          const st = unwrapData<{ paid?: boolean; orderStatus?: string }>(res.data);
          if (st.paid) {
            stopPoll();
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onCollected({
              kind: 'cashfree',
              cashfreeOrderId: qr.orderId,
              legalEntityId: qr.legalEntityId,
            });
          } else if (st.orderStatus) {
            const raw = String(st.orderStatus).toUpperCase();
            setStatusHint(
              raw === 'ACTIVE' || raw === 'PENDING'
                ? 'Waiting for customer to pay'
                : `Status: ${st.orderStatus}`,
            );
          }
        } catch {
          // keep polling
        }
      })();
    }, 3500);
    return () => stopPoll();
  }, [phase, qr, onCollected, stopPoll]);

  const uploadProofAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setUploadingProof(true);
    try {
      const name = asset.fileName ?? `upi-proof-${Date.now()}.jpg`;
      const up = await manufacturingApi.uploadPaymentProof({
        uri: asset.uri,
        name,
        type: asset.mimeType ?? 'image/jpeg',
      });
      const data = unwrapData<{ url?: string; fileName?: string }>(up.data);
      if (!data.url) throw new Error('Upload failed');
      setProofPreviewUri(asset.uri);
      setProofUrl(data.url);
      setProofName(data.fileName ?? name);
      void Haptics.selectionAsync();
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : 'Could not upload screenshot');
    } finally {
      setUploadingProof(false);
    }
  };

  const pickProofFromGallery = async () => {
    onMediaPickerActiveChange?.(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Photos', 'Allow photo access to attach UPI payment proof.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (picked.canceled || !picked.assets[0]) return;
      await uploadProofAsset(picked.assets[0]);
    } finally {
      onMediaPickerActiveChange?.(false);
    }
  };

  const captureProofPhoto = async () => {
    onMediaPickerActiveChange?.(true);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera', 'Allow camera to photograph the customer UPI success screen.');
        return;
      }
      const shot = await ImagePicker.launchCameraAsync({ quality: 0.85 });
      if (shot.canceled || !shot.assets[0]) return;
      await uploadProofAsset(shot.assets[0]);
    } finally {
      onMediaPickerActiveChange?.(false);
    }
  };

  const submitManual = () => {
    if (!proofUrl) return;
    void Haptics.selectionAsync();
    onCollected({
      kind: 'manual',
      transactionRef: 'UPI-SCREEN',
      documentUrl: proofUrl,
      documentName: proofName ?? undefined,
      existingBillId: supplyBillId?.trim() || undefined,
    });
  };

  const qrSource = qr?.qrBase64
    ? { uri: `data:image/png;base64,${qr.qrBase64.replace(/^data:image\/\w+;base64,/, '')}` }
    : null;

  const linkQrSource = link?.linkQrBase64
    ? {
        uri: `data:image/png;base64,${link.linkQrBase64.replace(/^data:image\/\w+;base64,/, '')}`,
      }
    : null;

  const showManualSection =
    phase === 'manual' || manualExpanded || (!usePaymentLink && phase === 'qr');

  const onRazorpayFallbackManual = useCallback((message?: string) => {
    if (message) setLoadError(message);
    setRazorpaySkipped(true);
  }, []);

  const requestRazorpayClose = useCallback(() => {
    Alert.alert(
      'UPI still waiting',
      'Customer payment may be in progress. Wait for “Payment received” or use screenshot proof.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Go back', style: 'destructive', onPress: onClose },
      ],
    );
  }, [onClose]);

  if (useRazorpay) {
    return (
      <View style={[s.root, { paddingTop: insets.top }]}>
        <View style={s.hd}>
          <Press onPress={requestRazorpayClose} style={s.back}>
            <ChevronLeft size={22} color={T.ink} strokeWidth={2.2} />
          </Press>
          <View style={{ flex: 1 }}>
            <Text style={s.h1}>UPI payment</Text>
          </View>
        </View>
        <RazorpayCollectView
          retailBranchId={retailBranchId}
          amountInr={amountInr}
          customerName={customerName}
          customerMobile={customerMobile}
          onClose={onClose}
          onCollected={onCollected}
          onFallbackManual={onRazorpayFallbackManual}
        />
      </View>
    );
  }

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.hd}>
        <Press onPress={onClose} style={s.back}>
          <ChevronLeft size={22} color={T.ink} strokeWidth={2.2} />
        </Press>
        <View style={{ flex: 1 }}>
          <Text style={s.h1}>UPI payment</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {phase === 'loading' ? (
            <View style={s.center}>
              <ActivityIndicator color={T.honey} size="large" />
              <Text style={s.mu}>{usePaymentLink ? 'Creating payment link…' : 'Generating QR…'}</Text>
            </View>
          ) : null}

          {phase === 'link' && (linkQrSource || link?.linkUrl) ? (
            <View style={s.qrCard}>
              <Text style={s.qrTitle}>Scan to pay</Text>
              <Text style={s.countdown}>Expires in {formatCountdown(countdownSec)}</Text>
              <View style={s.qrFrame} pointerEvents="none">
                {linkQrSource ? (
                  <Image source={linkQrSource} style={s.qrImg} resizeMode="contain" />
                ) : link?.linkUrl ? (
                  <QRCode value={link.linkUrl} size={240} />
                ) : null}
              </View>
              <Text style={s.status}>{statusHint}</Text>
            </View>
          ) : null}

          {phase === 'expired' ? (
            <View style={s.qrCard}>
              <Text style={s.err}>Payment link expired</Text>
              <Press onPress={() => void loadPaymentLink()} style={s.btn}>
                <Text style={s.btnTx}>Regenerate QR</Text>
              </Press>
            </View>
          ) : null}

          {phase === 'qr' && qrSource ? (
            <View style={s.qrCard}>
              <Text style={s.qrTitle}>Scan to pay</Text>
              <View style={s.qrFrame} pointerEvents="none">
                <Image source={qrSource} style={s.qrImg} resizeMode="contain" />
              </View>
              <Text style={s.status}>{statusHint}</Text>
              <Press onPress={() => void loadQr()} style={s.linkBtn}>
                <Text style={s.linkTx}>Refresh QR</Text>
              </Press>
            </View>
          ) : null}

          {usePaymentLink && phase === 'link' ? (
            <Press onPress={() => setManualExpanded((v) => !v)} style={s.linkBtn}>
              <Text style={s.linkTx}>
                {manualExpanded ? 'Hide manual UPI option' : 'Paid via other UPI?'}
              </Text>
            </Press>
          ) : null}

          {showManualSection && (
            <View style={s.manualCard}>
              <Text style={s.manualTitle}>
                {usePaymentLink ? 'Paid via other UPI' : phase === 'qr' ? 'Already paid?' : 'Payment proof'}
              </Text>
              {loadError ? <Text style={s.err}>{loadError}</Text> : null}
              <Text style={s.manualBody}>
                Photo or screenshot of customer UPI success screen (for accounts review).
              </Text>

              {proofPreviewUri ? (
                <Image source={{ uri: proofPreviewUri }} style={s.proofPreview} resizeMode="cover" />
              ) : null}

              <View style={s.proofActions}>
                <Pressable
                  onPress={() => void captureProofPhoto()}
                  disabled={uploadingProof}
                  style={({ pressed }) => [s.proofBtn, pressed && { opacity: 0.9 }]}
                >
                  <Text style={s.proofBtnTx}>Take photo</Text>
                </Pressable>
                <Pressable
                  onPress={() => void pickProofFromGallery()}
                  disabled={uploadingProof}
                  style={({ pressed }) => [s.proofBtnOutline, pressed && { opacity: 0.9 }]}
                >
                  <Text style={s.proofBtnOutlineTx}>
                    {uploadingProof ? 'Uploading…' : 'Choose screenshot'}
                  </Text>
                </Pressable>
              </View>

              {proofUrl ? (
                <Press onPress={submitManual} style={[s.btn, { marginTop: 12 }]}>
                  <Text style={s.btnTx}>Complete · pending review</Text>
                </Press>
              ) : null}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={s.amountBar}>
          <View style={s.amountIcon}>
            <Smartphone size={22} color={T.honeyInk} strokeWidth={2.2} />
          </View>
          <View style={s.amountCopy}>
            <Text style={s.amountLabel}>Payable</Text>
            <Text style={s.amountValue}>{inr(amountInr)}</Text>
          </View>
        </View>
        {usePaymentLink && (phase === 'link' || phase === 'loading') ? (
          <Text style={s.footerHint}>Payment confirms on this screen — do not mark paid manually.</Text>
        ) : null}
        {!usePaymentLink && phase === 'manual' && !proofUrl ? (
          <Text style={s.footerHint}>Attach proof to finish the bill.</Text>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  hd: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h1: { fontSize: 22, fontWeight: '800', color: T.ink },
  mu: { fontSize: 13, color: T.muted, marginTop: 2 },
  scroll: { padding: 16, paddingBottom: 24 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  qrCard: {
    backgroundColor: T.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: T.line,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  qrTitle: { fontSize: 18, fontWeight: '800', color: T.ink, marginBottom: 8 },
  countdown: { fontSize: 14, fontWeight: '700', color: T.muted, marginBottom: 12 },
  qrFrame: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: T.line,
  },
  qrImg: { width: 260, height: 260 },
  status: { marginTop: 14, fontSize: 14, fontWeight: '700', color: T.leaf, textAlign: 'center' },
  linkBtn: { marginTop: 10, padding: 8 },
  linkTx: { fontSize: 14, fontWeight: '700', color: T.leaf },
  manualCard: {
    backgroundColor: T.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: T.line,
    padding: 18,
  },
  manualTitle: { fontSize: 17, fontWeight: '800', color: T.ink, marginBottom: 6 },
  manualBody: { fontSize: 14, color: T.muted, lineHeight: 20, marginBottom: 12 },
  err: { fontSize: 13, color: T.bad, marginBottom: 8, textAlign: 'center' },
  proofPreview: {
    width: '100%',
    height: 200,
    borderRadius: 16,
    marginBottom: 12,
    backgroundColor: T.bg,
  },
  proofActions: { flexDirection: 'row', gap: 10 },
  proofBtn: {
    flex: 1,
    backgroundColor: T.leaf,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  proofBtnTx: { color: '#fff', fontWeight: '800', fontSize: 15 },
  proofBtnOutline: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: T.bg,
  },
  proofBtnOutlineTx: { color: T.ink, fontWeight: '800', fontSize: 14 },
  footer: {
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
  },
  footerHint: { fontSize: 12, color: T.muted, textAlign: 'center' },
  amountBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  amountIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: T.honey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountCopy: { flex: 1 },
  amountLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: T.muted,
  },
  amountValue: {
    fontSize: 28,
    fontWeight: '800',
    color: T.ink,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  btn: { backgroundColor: T.honey, borderRadius: 20, paddingVertical: 16, alignItems: 'center' },
  btnTx: { color: T.honeyInk, fontSize: 16, fontWeight: '800' },
});
