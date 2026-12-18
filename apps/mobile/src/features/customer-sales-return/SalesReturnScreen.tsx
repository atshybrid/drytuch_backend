// Presentational. Spec: reference/hivery-sales-return.html. Flow: Find bill -> Select items + reason -> Refund (method, approval rule, slide) -> Done. Plus History tab (today's returns).
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError } from '@gumasta/mobile-api';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { B, inr, tabular } from './theme';
import { REASONS, Reason, RefundMethod, SalesReturnData, SoldBill, SubmitResult, SubmitReturn } from './types';
import { approvalReason, billTotal, daysOld, isOutsideWindow, qtyLeft, refundAmount, refundVia, units } from './returnRules';
import { billNoMatchesScan } from '../../lib/invoice-scan-query';
import { SlideToConfirm } from './SlideToConfirm';

type Props = {
  data: SalesReturnData;
  onScan: () => void;
  onSubmit: (p: SubmitReturn, bill: SoldBill) => Promise<SubmitResult>;
  onShareReceipt: (r: SubmitResult) => void;
  onBack: () => void;
  resolveBill?: (billId: string) => Promise<SoldBill | null>;
  initialBill?: SoldBill | null;
  searchQuery?: string;
};
type Page = 'find' | 'items' | 'refund' | 'done';
const dstr = (b: SoldBill, today: string) => { const d = Math.round((new Date(today + 'T00:00:00').getTime() - new Date(b.dateISO + 'T00:00:00').getTime()) / 86400000); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(b.dateISO + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }); };
const MODE_ICON: Record<string, MfgIconName> = { Cash: 'cash', UPI: 'card', Card: 'card' };

export function SalesReturnScreen({
  data,
  onScan,
  onSubmit,
  onShareReceipt,
  onBack,
  resolveBill,
  initialBill,
  searchQuery,
}: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'new' | 'hist'>('new'); const [page, setPage] = useState<Page>(initialBill ? 'items' : 'find'); const [q, setQ] = useState(''); const [f, setF] = useState<'all' | 'today' | 'yest' | 'old'>('all');
  const [bill, setBill] = useState<SoldBill | null>(initialBill ?? null); const [qty, setQty] = useState<Record<string, number>>({}); const [reason, setReason] = useState<Reason | ''>(''); const [restock, setRestock] = useState(true); const [method, setMethod] = useState<RefundMethod>('original');
  const [res, setRes] = useState<SubmitResult | null>(null); const [busy, setBusy] = useState(false); const [picking, setPicking] = useState(false);
  const { policy: pol, todayISO: today } = data;
  useEffect(() => {
    if (searchQuery) setQ(searchQuery);
  }, [searchQuery]);
  const reset = () => { setPage('find'); setBill(null); setQty({}); setReason(''); setRestock(true); setMethod('original'); setQ(''); setF('all'); };
  const amount = bill ? refundAmount(bill, qty) : 0, u = units(qty), ap = bill ? approvalReason(bill, qty, method, today, pol) : null;
  const send = async () => {
    if (!bill || busy) return;
    const lines = Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([lineId, n]) => ({ lineId, qty: n }));
    if (!lines.length) {
      Alert.alert('Return', 'Select at least one item to return.');
      return;
    }
    if (!reason) {
      Alert.alert('Return', 'Choose a return reason on the previous step.');
      return;
    }
    setBusy(true);
    try {
      const r = await onSubmit(
        {
          billId: bill.id,
          lines,
          reason: reason as Reason,
          addBackToStock: restock,
          method,
        },
        bill,
      );
      setRes(r);
      setPage('done');
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : e instanceof Error
            ? e.message
            : 'Could not submit return';
      Alert.alert('Return failed', msg);
    } finally {
      setBusy(false);
    }
  };
  const pickBill = async (b: SoldBill) => {
    setPicking(true);
    try {
      const full = resolveBill ? await resolveBill(b.id) : b;
      if (!full) return;
      setBill(full);
      setQty({});
      setReason('');
      setPage('items');
    } finally {
      setPicking(false);
    }
  };
  const listTotal = (b: SoldBill) => (b.total != null ? b.total : billTotal(b));
  const itemCount = (b: SoldBill) => b.lineCount ?? b.lines.length;
  const Top = ({ t, sub, back }: { t: string; sub: string; back?: () => void }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 10 }}>
      {back ? (
        <Pressable onPress={back} accessibilityLabel="Back" style={sq}>
          <View style={{ transform: [{ rotate: '180deg' }] }}>
            <MfgIcon name="chevron-right" size={20} color={B.ink} />
          </View>
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: B.ink, letterSpacing: -0.3 }}>{t}</Text>
        <Text style={{ color: B.muted, fontSize: 12.5 }}>{sub}</Text>
      </View>
    </View>
  );

  if (page === 'done' && res) return (
    <View style={{ flex: 1, backgroundColor: B.bg }}><ScrollView contentContainerStyle={{ padding: 16, paddingTop: 90, alignItems: 'center' }}>
      <Animated.View entering={ZoomIn.springify()} style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: res.pendingApproval ? B.amber : B.green, alignItems: 'center', justifyContent: 'center' }}>{res.pendingApproval ? <MfgIcon name="document" size={36} color="#fff" /> : <MfgIcon name="check" size={40} color="#fff" />}</Animated.View>
      <Text style={{ fontSize: 24, fontWeight: '800', color: B.ink, marginTop: 16 }}>{res.pendingApproval ? 'Sent for approval' : 'Refund done'}</Text>
      <Text style={{ color: B.muted, textAlign: 'center', marginTop: 4 }}>{res.pendingApproval ? `${pol.approverName} will review ${res.no}. Stock and cash change after approval.` : `Credit note ${res.no} created`}</Text>
      <Text style={[{ fontSize: 36, fontWeight: '800', color: B.ink, marginTop: 8 }, tabular]}>{inr(res.amount)}</Text><Text style={{ color: B.muted }}>{res.pendingApproval ? 'Requested via ' : 'Refunded via '}{res.via}</Text>
      <View style={[card, { alignSelf: 'stretch', marginTop: 20, paddingVertical: 6 }]}>{[['Bill', bill!.no], ['Items', `${u} ${u === 1 ? 'unit' : 'units'}`], ['Reason', reason], ['Stock', restock ? 'Added back' : 'Write-off']].map(([l, v], i) => <Ln key={l} l={l} v={v} first={!i} />)}</View></ScrollView>
      <View style={foot}><Pressable onPress={() => onShareReceipt(res)} style={[btn(B.greenSoft), { marginBottom: 10 }]}><Text style={{ fontSize: 16, fontWeight: '800', color: B.green }}>Share receipt</Text></Pressable><Pressable onPress={() => { reset(); setTab('hist'); }} style={btn(B.green)}><Text style={{ fontSize: 16, fontWeight: '800', color: B.onGreen }}>Done</Text></Pressable></View></View>);

  if (page === 'items' && bill) { const ok = u > 0 && !!reason; return (
    <View style={{ flex: 1, backgroundColor: B.bg }}><Top t="Select items" sub={`Bill ${bill.no} · ${dstr(bill, today)}`} back={() => setPage('find')} /><Steps n={2} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 2 }} showsVerticalScrollIndicator={false}>
        <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: '800', color: B.ink }}>{bill.customer}</Text><Text style={[{ color: B.muted, fontSize: 12.5, marginTop: 2 }, tabular]}>{dstr(bill, today)} {bill.time} · Paid by {bill.mode}</Text></View><Tag tone={isOutsideWindow(bill, today, pol) ? 'a' : 'g'} t={isOutsideWindow(bill, today, pol) ? `${daysOld(bill, today)} days old` : 'In window'} /></View>
        <Cap t="Items sold" right={<Pressable onPress={() => setQty(Object.fromEntries(bill.lines.map(l => [l.id, qtyLeft(l)])))}><Text style={{ color: B.green, fontWeight: '800', fontSize: 13 }}>Select all</Text></Pressable>} />
        {bill.lines.map(l => { const n = qty[l.id] || 0, left = qtyLeft(l);
          return <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: n ? B.greenSoft : B.surface, borderWidth: 1, borderColor: n ? B.green : B.line, borderRadius: 18, padding: 12, paddingLeft: 14, marginBottom: 10, opacity: left ? 1 : 0.5 }}>
            <View style={{ flex: 1 }}><Text style={{ fontSize: 15, fontWeight: '800', color: B.ink }}>{l.name}</Text><Text style={[{ color: B.muted, fontSize: 12.5, marginTop: 3 }, tabular]}>{inr(l.unitPrice)} each · Sold <Text style={{ color: B.ink, fontWeight: '800' }}>{l.qtySold}</Text>{l.qtyReturned ? ` · Returned ${l.qtyReturned}` : ''}</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: B.bg, borderRadius: 14, padding: 3 }}><Step l="−" off={!n} onPress={() => setQty(s => ({ ...s, [l.id]: n - 1 }))} /><Text style={[{ minWidth: 30, textAlign: 'center', fontWeight: '800', fontSize: 16, color: B.ink }, tabular]}>{n}</Text><Step l="+" off={n >= left} onPress={() => setQty(s => ({ ...s, [l.id]: n + 1 }))} /></View></View>; })}
        <Cap t="Reason" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{REASONS.map(r => <Pressable key={r.reason} onPress={() => { setReason(r.reason); setRestock(r.resellable); }} style={chip(reason === r.reason)}><Text style={{ fontWeight: '700', fontSize: 13, color: reason === r.reason ? B.onGreen : B.muted }}>{r.reason}</Text></Pressable>)}</View>
        <Pressable onPress={() => setRestock(!restock)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 16, padding: 12, paddingHorizontal: 14, marginTop: 10 }}><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: B.ink }}>Add back to stock</Text><Text style={{ color: B.muted, fontSize: 12.5 }}>{restock ? 'Items return to sellable stock' : 'Items go to damaged / write-off'}</Text></View><View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: restock ? B.green : B.track, justifyContent: 'center' }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', marginLeft: restock ? 21 : 3 }} /></View></Pressable>
      </ScrollView>
      <View style={foot}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}><Text style={[{ color: B.muted, fontSize: 13 }, tabular]}>{u} {u === 1 ? 'unit' : 'units'} selected</Text><Text style={[{ fontSize: 20, fontWeight: '800', color: B.ink }, tabular]}>{inr(amount)}</Text></View>
        <Pressable disabled={!ok} onPress={() => setPage('refund')} style={btn(ok ? B.green : B.track)}><Text style={{ fontSize: 16, fontWeight: '800', color: ok ? B.onGreen : B.muted }}>{u ? (reason ? 'Continue to refund' : 'Choose a reason') : 'Select items to return'}</Text></Pressable></View></View>); }

  if (page === 'refund' && bill) {
    const M: [RefundMethod, string, string, MfgIconName][] = [
      ['original', 'Original payment', bill.mode, MODE_ICON[bill.mode] ?? 'cash'],
      ['cash', 'Cash', 'Paid from drawer', 'cash'],
      ['credit', 'Store credit', 'Customer can use on next bill', 'wallet'],
      ['exchange', 'Exchange', 'Continue to new bill', 'sale'],
    ];
    return (
    <View style={{ flex: 1, backgroundColor: B.bg }}><Top t="Refund" sub={`Bill ${bill.no}`} back={() => setPage('items')} /><Steps n={3} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 2 }} showsVerticalScrollIndicator={false}>
        <View style={{ borderRadius: 22, overflow: 'hidden', marginBottom: 12 }}><LinearGradient colors={[B.greenDark, '#2A5A3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18 }}><Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: 'rgba(255,255,255,.7)' }}>REFUND AMOUNT</Text><Text style={[{ fontSize: 38, fontWeight: '800', color: '#fff' }, tabular]}>{inr(amount)}</Text><Text style={{ color: 'rgba(255,255,255,.8)', fontSize: 13 }}>{u} {u === 1 ? 'unit' : 'units'} · {reason}{restock ? ' · back to stock' : ' · write-off'}</Text></LinearGradient></View>
        {ap ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: B.amberSoft, borderRadius: 18, padding: 12, paddingHorizontal: 14, marginBottom: 12 }}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: B.slate, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>{pol.approverName.split(' ').map(w => w[0]).join('').slice(0, 2)}</Text></View><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: B.ink }}>Manager approval needed</Text><Text style={{ color: B.amber, fontWeight: '700', fontSize: 12.5 }}>{ap}</Text></View></View> : null}
        <View style={[card, { paddingVertical: 6 }]}>{bill.lines.filter(l => qty[l.id]).map((l, i) => <Ln key={l.id} l={`${l.name} × ${qty[l.id]}`} v={inr(l.unitPrice * qty[l.id])} first={!i} />)}<Ln l="Total refund" v={inr(amount)} total /></View>
        <Cap t="Refund to" />
        {M.map(([k, l, s, iconName]) => { const on = method === k; return <Pressable key={k} onPress={() => setMethod(k)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? B.greenSoft : B.surface, borderWidth: 2, borderColor: on ? B.green : B.line, borderRadius: 18, padding: 12, paddingHorizontal: 14, marginBottom: 10 }}>
          <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: on ? B.green : B.greenSoft, alignItems: 'center', justifyContent: 'center' }}><MfgIcon name={iconName} size={20} color={on ? B.onGreen : B.green} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: B.ink }}>{l}</Text><Text style={{ color: B.muted, fontSize: 12.5 }}>{s}</Text></View>
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? B.green : B.line, backgroundColor: on ? B.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <MfgIcon name="check" size={12} color={B.onGreen} /> : null}</View></Pressable>; })}
      </ScrollView>
      <View style={foot}>{ap ? <Pressable disabled={busy} onPress={() => void send()} style={[btn(B.green), { flexDirection: 'row', gap: 8, opacity: busy ? 0.6 : 1, justifyContent: 'center' }]}><MfgIcon name="document" size={20} color={B.onGreen} /><Text style={{ fontSize: 16, fontWeight: '800', color: B.onGreen }}>{busy ? 'Submitting…' : `Send ${inr(amount)} for approval`}</Text></Pressable>
        : <SlideToConfirm key={method} label={`Slide to refund ${inr(amount)}`} disabled={busy} onConfirm={() => void send()} />}</View></View>); }

  // find + history
  const L = data.recentBills.filter(b => { const d = daysOld(b, today); return (f === 'all' || (f === 'today' && d === 0) || (f === 'yest' && d === 1) || (f === 'old' && d > 1)) && (q.trim().length < 2 || billNoMatchesScan(b.no, q) || (b.customer + (b.phone || '')).toLowerCase().includes(q.toLowerCase())); });
  const tot = data.todayReturns.filter(r => r.status === 'refunded').reduce((a, r) => a + r.amount, 0), pend = data.todayReturns.filter(r => r.status === 'pending').length;
  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}><Top t="Sales return" sub={tab === 'new' ? `Return window ${pol.returnWindowDays} days` : "Today's returns"} back={onBack} />
      <View style={{ flexDirection: 'row', backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 14, padding: 3, marginHorizontal: 16, marginBottom: 10 }}>{([['new', 'New return'], ['hist', 'History']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? B.greenSoft : 'transparent' }}><Text style={{ fontWeight: '700', color: tab === k ? B.green : B.muted }}>{l}</Text></Pressable>)}</View>
      {tab === 'new' && <Steps n={1} />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 2 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {tab === 'new' ? <>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 15, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, paddingHorizontal: 12 }}><MfgIcon name="search" size={20} color={B.muted} /><TextInput value={q} onChangeText={setQ} placeholder="Bill no, phone or name" placeholderTextColor={B.muted} style={{ flex: 1, fontSize: 15, color: B.ink }} /></View><Pressable onPress={onScan} accessibilityLabel="Scan bill QR" style={[sq, { width: 48, height: 48 }]}><MfgIcon name="scan" size={20} color={B.ink} /></Pressable></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{([['all', 'All'], ['today', 'Today'], ['yest', 'Yesterday'], ['old', 'Older']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setF(k)} style={chip(f === k)}><Text style={{ fontWeight: '700', fontSize: 13, color: f === k ? B.onGreen : B.muted }}>{l}</Text></Pressable>)}</ScrollView>
          {L.length === 0 && <View style={{ alignItems: 'center', padding: 26 }}><Text style={{ fontSize: 16, fontWeight: '800', color: B.ink }}>No bill found</Text><Text style={{ color: B.muted }}>Check the bill number or phone.</Text></View>}
          {picking ? <ActivityIndicator color={B.green} style={{ marginVertical: 16 }} /> : null}
          {L.map((b, i) => <Animated.View key={b.id} entering={FadeInDown.delay(i * 35).duration(300)}><Pressable disabled={picking} onPress={() => void pickBill(b)} style={card}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: B.ink }}>Bill {b.no}</Text><Text style={[{ fontSize: 18, fontWeight: '800', color: B.ink }, tabular]}>{inr(listTotal(b))}</Text></View>
            <Text style={[{ color: B.muted, fontSize: 12.5, marginTop: 3 }, tabular]}>{dstr(b, today)} · {b.time} · {b.customer}{b.phone ? ` · ${b.phone}` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}><Tag t={`${itemCount(b)} ${itemCount(b) === 1 ? 'item' : 'items'}`} /><Tag t={b.mode} />{isOutsideWindow(b, today, pol) && <Tag tone="a" t="Outside return window" />}</View></Pressable></Animated.View>)}
        </> : <>
          <View style={{ borderRadius: 22, overflow: 'hidden', marginBottom: 12 }}><LinearGradient colors={[B.greenDark, '#2A5A3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18 }}><Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: 'rgba(255,255,255,.7)' }}>REFUNDED TODAY</Text><Text style={[{ fontSize: 38, fontWeight: '800', color: '#fff' }, tabular]}>{inr(tot)}</Text><Text style={{ color: 'rgba(255,255,255,.8)', fontSize: 13 }}>{data.todayReturns.length} returns</Text>
            <View style={{ flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.18)' }}>{[['Completed', data.todayReturns.filter(r => r.status === 'refunded').length], ['Pending approval', pend]].map(([l, v]) => <View key={String(l)} style={{ flex: 1 }}><Text style={{ fontSize: 11.5, fontWeight: '700', color: 'rgba(255,255,255,.7)' }}>{l}</Text><Text style={[{ fontSize: 18, fontWeight: '800', color: '#fff' }, tabular]}>{v}</Text></View>)}</View></LinearGradient></View>
          {data.todayReturns.map(r => <View key={r.id} style={card}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: B.ink }}>{r.no}</Text><Text style={[{ fontSize: 18, fontWeight: '800', color: B.ink }, tabular]}>{inr(r.amount)}</Text></View><Text style={[{ color: B.muted, fontSize: 12.5, marginTop: 3 }, tabular]}>Bill {r.billNo} · {r.time} · {r.via}</Text><View style={{ flexDirection: 'row', marginTop: 8 }}><Tag tone={r.status === 'refunded' ? 'g' : r.status === 'pending' ? 'a' : 'r'} t={r.status === 'refunded' ? 'Refunded' : r.status === 'pending' ? 'Pending approval' : 'Rejected'} /></View></View>)}
        </>}
      </ScrollView></View>);
}
const sq = { width: 42, height: 42, borderRadius: 14, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, alignItems: 'center', justifyContent: 'center' } as const;
const card = { backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 20, padding: 14, paddingHorizontal: 16, marginBottom: 10 } as const;
const foot = { padding: 16, paddingBottom: 28, backgroundColor: B.bg, borderTopWidth: 1, borderTopColor: B.line } as const;
const btn = (bg: string) => ({ height: 54, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' } as const);
const chip = (on: boolean) => ({ height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: on ? B.green : B.surface, borderWidth: 1, borderColor: on ? B.green : B.line } as const);
const Cap = ({ t, right }: { t: string; right?: React.ReactNode }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 8, marginHorizontal: 2 }}><Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted }}>{t.toUpperCase()}</Text>{right}</View>;
const Tag = ({ t, tone }: { t: string; tone?: 'a' | 'g' | 'r' }) => <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center', backgroundColor: tone === 'a' ? B.amberSoft : tone === 'g' ? B.greenSoft : tone === 'r' ? B.redSoft : B.track }}><Text style={{ fontSize: 11.5, fontWeight: '800', color: tone === 'a' ? B.amber : tone === 'g' ? B.green : tone === 'r' ? B.red : B.muted }}>{t}</Text></View>;
const Ln = ({ l, v, first, total }: { l: string; v: string; first?: boolean; total?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 12, borderTopWidth: first ? 0 : total ? 2 : 1, borderTopColor: total ? B.ink : B.line }}><Text style={{ color: total ? B.ink : B.muted, fontWeight: total ? '700' : '400' }}>{l}</Text><Text style={[{ fontWeight: '800', color: total ? B.green : B.ink, fontSize: total ? 18 : 14 }, tabular]}>{v}</Text></View>;
const Step = ({ l, off, onPress }: { l: string; off?: boolean; onPress: () => void }) => <Pressable onPress={onPress} disabled={off} style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: B.surface, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 }}><Text style={{ fontWeight: '800', fontSize: 18, color: B.ink }}>{l}</Text></Pressable>;
/** 3-step header: Bill, Items, Refund (done = green check, current = ring). */
const Steps = ({ n }: { n: 1 | 2 | 3 }) => <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, paddingBottom: 12 }}>{['Bill', 'Items', 'Refund'].map((l, i) => { const d = i < n - 1, c = i === n - 1; return <React.Fragment key={l}>{i > 0 && <View style={{ flex: 1, height: 2, marginHorizontal: 8, backgroundColor: i < n ? B.green : B.track }} />}<View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: d ? B.green : c ? B.surface : B.track, borderWidth: c ? 2 : 0, borderColor: B.green }}>{d ? <MfgIcon name="check" size={13} color={B.onGreen} /> : <Text style={{ fontSize: 12, fontWeight: '800', color: c ? B.green : B.muted }}>{i + 1}</Text>}</View><Text style={{ fontSize: 12.5, fontWeight: '700', color: d || c ? B.ink : B.muted }}>{l}</Text></View></React.Fragment>; })}</View>;
export default SalesReturnScreen;
