import { useCallback, useRef, useState } from 'react';
import { Linking, Share } from 'react-native';
import { cafeApi } from './api';
import { unwrapData } from './unwrap';
import { sharePassQrImage } from './pass-qr-share';
import type { CafePassCardModel } from '../components/cafe/CafePassDigitalCard';

export function usePassShareActions(passId: string, cardModel: CafePassCardModel | null) {
  const qrRef = useRef<{ toDataURL: (cb: (url: string) => void) => void } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const whatsApp = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await cafeApi.passShareCard(passId);
      const data = unwrapData<{ whatsappUrl?: string }>(res.data);
      if (data.whatsappUrl) await Linking.openURL(data.whatsappUrl);
      else setError('WhatsApp link not available');
    } catch {
      setError('Could not open WhatsApp');
    } finally {
      setBusy(false);
    }
  }, [passId]);

  const shareQr = useCallback(() => {
    if (!cardModel) return;
    qrRef.current?.toDataURL((dataUrl: string) => {
      void sharePassQrImage(dataUrl, `${cardModel.planName} — ${cardModel.customerName}`);
    });
  }, [cardModel]);

  const systemShare = useCallback(async () => {
    if (!cardModel) return;
    try {
      await Share.share({
        message: `${cardModel.cafeName} pass for ${cardModel.customerName}\nPlan: ${cardModel.planName}\nPass ID: ${cardModel.passId}`,
      });
    } catch {
      setError('Share cancelled');
    }
  }, [cardModel]);

  const printHint = useCallback(() => {
    setError('Use Download, then print from your gallery or share sheet.');
  }, []);

  return {
    qrRef,
    shareOpen,
    setShareOpen,
    busy,
    error,
    setError,
    whatsApp,
    shareQr,
    systemShare,
    printHint,
  };
}
