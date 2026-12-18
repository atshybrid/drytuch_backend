/**
 * ThermalPrint.tsx: the print step. Paper feeds out of the slot row by row while the printer buzzes,
 * then the strip is "torn" with a little wiggle and the action bar slides up.
 * Printer offline: shows the error state with Retry and Save PDF.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { ArrowRight, X } from './pos-icons';
import * as Haptics from './pos-haptics';
import { Press, T } from '../../ui/pos-primitives';
import { PosPrintActionRow } from '../../components/sales/pos-print-actions';
import { Row, receiptRows } from './receipt';
import { usePos } from './store';
import { usePosBridge } from './pos-bridge';
import { kickoffPosBillPrint, isPosBillPrintInFlight } from './pos-print-kickoff';
import { posFeedback } from './pos-feedback';
import { usePosStepFeedback } from './use-pos-step-feedback';
import { useBranch } from '../../lib/branch-context';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
const PAPER = '#FBFAF4', INK = '#1A1A18';

function Bars({ seed }: { seed: string }) {
  let n = parseInt(seed.replace(/\D/g, ''), 10) || 7;
  const bars = Array.from({ length: 46 }, () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return 1 + (n % 3); });
  return <View style={{ flexDirection: 'row', justifyContent: 'center', height: 34, marginVertical: 8, gap: 1.5 }}>{bars.map((w, i) => <View key={i} style={{ width: w, backgroundColor: INK }} />)}</View>;
}

function RowView({ r }: { r: Row }) {
  switch (r.k) {
    case 'hr': return <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#9C9A8C', marginVertical: 6 }} />;
    case 'big': return <Text style={[s.t, { textAlign: 'center', fontSize: 15, fontWeight: '700', letterSpacing: 1 }]}>{r.a}</Text>;
    case 'center': return <Text style={[s.t, { textAlign: 'center' }]}>{r.a}</Text>;
    case 'te': return <Text style={[s.t, { textAlign: 'center', fontFamily: undefined, fontWeight: '700', fontSize: 12 }]}>{r.a}</Text>;
    case 'text': return <Text style={s.t}>{r.a}</Text>;
    case 'bars': return <Bars seed={r.a ?? ''} />;
    case 'tot': return <View style={s.lr}><Text style={[s.t, { fontWeight: '700', fontSize: 14 }]}>{r.a}</Text><Text style={[s.t, { fontWeight: '700', fontSize: 14 }]}>{r.b}</Text></View>;
    case 'bold-lr': return <View style={s.lr}><Text style={[s.t, { fontWeight: '700' }]}>{r.a}</Text><Text style={[s.t, { fontWeight: '700' }]}>{r.b}</Text></View>;
    default: return <View style={s.lr}><Text style={s.t}>{r.a}</Text><Text style={s.t}>{r.b}</Text></View>;
  }
}

export function ThermalPrint({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const bridge = usePosBridge();
  const { branch } = useBranch();
  const { s: st } = usePos();
  const bill = st.bills.find((b) => b.no === route.params.no)!;
  const rows = useMemo(
    () => receiptRows(bill, st.items, { branchState: branch?.state }),
    [bill, st.items, branch?.state],
  );
  const [online, setOnline] = useState(true);
  const [shown, setShown] = useState(0);
  const [state, setState] = useState<'printing' | 'done' | 'error'>('printing');
  const [run, setRun] = useState(0);
  const tops = useRef<number[]>([]);
  const successPlayed = useRef(false);
  usePosStepFeedback();
  const feed = useSharedValue(0);
  const buzz = useSharedValue(0);
  const tear = useSharedValue(0);
  const bar = useSharedValue(0);

  const sendToPrinter = React.useCallback(() => {
    if (!bill?.apiPayload || !bridge.printerReady) {
      setOnline(false);
      return false;
    }
    const started = kickoffPosBillPrint(bridge, bill.no, bill.apiPayload);
    if (started || isPosBillPrintInFlight(bill.no)) setOnline(true);
    else if (!bridge.printerReady) setOnline(false);
    return started;
  }, [bill?.apiPayload, bill?.no, bridge]);

  useEffect(() => {
    if (!bill?.no || !bill.apiPayload) return;
    sendToPrinter();
  }, [bill?.no, bill?.apiPayload, bridge.printerReady, sendToPrinter]);

  const savePdf = React.useCallback(async () => {
    const esc = (t: string) =>
      t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const body = rows
      .map((r) => {
        if (r.k === 'hr') return '<hr/>';
        if (r.b) return `<div style="display:flex;justify-content:space-between"><span>${esc(r.a ?? '')}</span><span>${esc(r.b)}</span></div>`;
        return `<div>${esc(r.a ?? '')}</div>`;
      })
      .join('');
    const html = `<!DOCTYPE html><html><body style="font-family:monospace;font-size:12px;padding:16px">${body}</body></html>`;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Invoice ${bill.no}` });
      } else {
        Alert.alert('Saved', uri);
      }
    } catch {
      Alert.alert('Could not save PDF', 'Check storage permission or try again.');
    }
  }, [bill.no, rows]);

  useEffect(() => {
    setShown(0);
    feed.value = 0;
    if (!online) {
      setState('error');
      bar.value = 0;
      return;
    }
    bar.value = 120;
    setState('printing');
    buzz.value = withRepeat(withSequence(withTiming(0.8, { duration: 45 }), withTiming(-0.8, { duration: 45 })), -1);
    let i = 0;
    const id = setInterval(() => {
      if (i < rows.length) {
        const y = tops.current[i];
        if (y != null) feed.value = withTiming(y + 4, { duration: 120, easing: Easing.linear });
        i++; setShown(i);
        if (i % 3 === 0) Haptics.selectionAsync();
      } else {
        clearInterval(id); buzz.value = withTiming(0); setState('done');
        if (!successPlayed.current) {
          successPlayed.current = true;
          void posFeedback('success');
        }
        tear.value = withSequence(withTiming(1, { duration: 240 }), withSpring(0, { damping: 6 }));
        bar.value = withSpring(0, { damping: 14 });
      }
    }, 120);
    return () => { clearInterval(id); buzz.value = 0; };
  }, [run, online]);

  const feedA = useAnimatedStyle(() => ({ height: feed.value, transform: [{ translateY: tear.value * 7 }, { rotate: `${tear.value * -1.4}deg` }] }));
  const prnA = useAnimatedStyle(() => ({ transform: [{ translateX: buzz.value }] }));
  const barA = useAnimatedStyle(() => ({ transform: [{ translateY: bar.value }] }));
  const label = state === 'printing' ? `Printing… ${shown}/${rows.length}` : state === 'done' ? 'Receipt ready · tear off' : '';

  return (
    <View style={{ flex: 1, backgroundColor: '#0B120D', paddingTop: insets.top }}>
      <View style={s.top}>
        <Press onPress={() => navigation.popToTop()} style={s.ib}><X size={22} color="#EAF3EB" strokeWidth={2.2} /></Press>
        <Text style={s.h2} numberOfLines={1}>{state === 'error' ? 'Cannot print' : state === 'printing' ? 'Printing invoice' : `Invoice ${bill.no}`}</Text>
        <Pressable style={s.chip} onPress={() => setOnline(!online)}>
          <View style={[s.dot, !online && { backgroundColor: '#F0806F' }]} /><Text style={s.chipTx}>{online ? 'RP-3160 · 58mm' : 'Printer offline'}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: 200, paddingTop: 6 }} showsVerticalScrollIndicator={false}>
        <Animated.View style={[s.printer, prnA]}>
          <Text style={s.lb2}>HIVERY PRINT</Text>
          <View style={[s.led, state === 'printing' && { backgroundColor: T.honey }]} />
          <View style={s.slot} />
        </Animated.View>
        <Animated.View style={[s.feed, feedA]}>
          <View style={s.paper}>
            {rows.map((r, i) => (
              <View key={i} style={{ opacity: i < shown ? 1 : 0 }} onLayout={(e) => { tops.current[i] = e.nativeEvent.layout.y + e.nativeEvent.layout.height + 10; }}>
                <RowView r={r} />
              </View>
            ))}
          </View>
        </Animated.View>
        {state !== 'error' && <Text style={s.wait}>{label}</Text>}
        {state === 'error' && (
          <Animated.View entering={FadeIn} style={s.err}>
            <Text style={s.errH}>Printer not found</Text>
            <Text style={s.errTx}>Switch on the printer and Bluetooth, then try again. You can also save the invoice as a PDF.</Text>
          </Animated.View>
        )}
      </ScrollView>
      <Animated.View style={[s.bar, { paddingBottom: insets.bottom + 14 }, barA]}>
        <PosPrintActionRow
          left={
            state === 'error'
              ? {
                  label: 'Retry',
                  icon: 'refresh',
                  onPress: () => {
                    setOnline(true);
                    if (bill?.apiPayload && bridge.printerReady) {
                      void bridge.printSavedBill(bill.apiPayload).catch(() => setOnline(false));
                    }
                    setRun((x) => x + 1);
                  },
                }
              : {
                  label: 'Reprint',
                  icon: 'printer-outline',
                  onPress: () => {
                    if (bill?.apiPayload && bridge.printerReady) {
                      void bridge.printSavedBill(bill.apiPayload);
                    }
                    setRun((x) => x + 1);
                  },
                }
          }
          right={
            state === 'error'
              ? { label: 'Save PDF', icon: 'share-variant', onPress: () => void savePdf() }
              : { label: 'Share', icon: 'share-variant', onPress: () => void savePdf() }
          }
        />
        <Press onPress={() => navigation.popToTop()} style={s.btn}>
          <Text style={s.btnTx}>New sale</Text>
          <ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} />
        </Press>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  ib: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.12)', backgroundColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center' },
  h2: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '800' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,.14)', backgroundColor: 'rgba(255,255,255,.06)', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 },
  chipTx: { color: '#EAF3EB', fontSize: 12, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#6DBB8A' },
  printer: { width: 280, height: 70, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, backgroundColor: '#22332A', zIndex: 3, shadowColor: '#000', shadowOpacity: 0.7, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  lb2: { position: 'absolute', top: 12, left: 18, color: '#8FA597', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  led: { position: 'absolute', top: 14, right: 18, width: 8, height: 8, borderRadius: 4, backgroundColor: '#6DBB8A' },
  slot: { position: 'absolute', left: 14, right: 14, bottom: 12, height: 12, borderRadius: 6, backgroundColor: '#050A07' },
  feed: { width: 232, marginTop: -14, overflow: 'hidden', zIndex: 2, },
  paper: { width: 232, backgroundColor: PAPER, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 10 },
  t: { color: INK, fontFamily: MONO, fontSize: 11.5, lineHeight: 17 },
  lr: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  wait: { marginTop: 14, color: '#8FA597', fontSize: 13, fontWeight: '600' },
  err: { maxWidth: 300, padding: 18, alignItems: 'center' },
  errH: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: 6 },
  errTx: { color: '#8FA597', fontSize: 13, textAlign: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingTop: 14, backgroundColor: '#0B120D' },
  btn: { backgroundColor: T.honey, borderRadius: 20, paddingVertical: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnTx: { color: T.honeyInk, fontSize: 17, fontWeight: '800' },
});
