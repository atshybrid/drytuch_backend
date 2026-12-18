import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { AttentionItem } from './use-branch-dashboard';
import {
  buildDeskBriefingText,
  briefingPreviewText,
  markDeskBriefingPlayedToday,
  shouldPlayAutoDeskBriefing,
  isDeskBriefingMuted,
} from '../lib/branch-desk-briefing';
import { getCachedLanguage } from '../lib/language-storage';
import {
  speakManufacturingDeskBriefing,
  stopManufacturingDeskSpeech,
} from '../lib/manufacturing-desk-speak';

export function useBranchDeskBriefing(
  items: AttentionItem[],
  ctx: { branchName?: string; todaySales?: number },
  opts?: { autoOnMount?: boolean },
) {
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const busyRef = useRef(false);
  const preview = briefingPreviewText(items);

  useEffect(() => {
    void isDeskBriefingMuted().then(setMuted);
  }, []);

  const stop = useCallback(() => {
    stopManufacturingDeskSpeech();
    setSpeaking(false);
    busyRef.current = false;
  }, []);

  const speakBriefing = useCallback(async () => {
    if (await isDeskBriefingMuted()) {
      setMuted(true);
      return;
    }
    if (busyRef.current) {
      stop();
      return;
    }
    busyRef.current = true;
    setSpeaking(true);
    try {
      const lang = (await getCachedLanguage()) ?? 'te';
      const text = buildDeskBriefingText(items, ctx, lang);
      await speakManufacturingDeskBriefing(text, lang);
    } finally {
      busyRef.current = false;
      setSpeaking(false);
    }
  }, [items, ctx.branchName, ctx.todaySales, stop]);

  useFocusEffect(
    useCallback(() => {
      return () => stop();
    }, [stop]),
  );

  const autoStarted = useRef(false);
  useEffect(() => {
    if (!opts?.autoOnMount || autoStarted.current) return;
    let cancelled = false;
    void (async () => {
      const ok = await shouldPlayAutoDeskBriefing();
      if (!ok || cancelled) return;
      autoStarted.current = true;
      await markDeskBriefingPlayedToday();
      await new Promise((r) => setTimeout(r, 900));
      if (cancelled || (await isDeskBriefingMuted())) return;
      await speakBriefing();
    })();
    return () => {
      cancelled = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per home mount
  }, [opts?.autoOnMount]);

  return { speaking, preview, speakBriefing, stop, muted, setMuted };
}
