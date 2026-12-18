import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { B } from '../theme';
import { Btn } from './primitives';
import { SlideToConfirm } from '../SlideToConfirm';

export function BottomSheet({ visible, onClose, title, sub, children }: { visible: boolean; onClose: () => void; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#0006' }} onPress={onClose} accessibilityLabel="Close" />
      <View style={{ backgroundColor: B.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%', padding: 20 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: B.ink }}>{title}</Text>{sub ? <Text style={{ color: B.muted, marginBottom: 8 }}>{sub}</Text> : null}
        <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView></View></Modal>);
}

export type Field = {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'date' | 'time' | 'area';
  required?: boolean;
  options?: string[];
  /** When set, chips show label but stored value is `value`. */
  selectItems?: { value: string; label: string }[];
  initial?: string;
  placeholder?: string;
  validate?: (v: string, all: Record<string, string>) => string | null;
};

/**
 * The ONLY form in the HR module. Add employee, edit, comp, advance, deduction, leave on behalf, decline reason,
 * manual punch, mark attendance, movement, exit, masters (dept/designation/shift/site/leave type) all use it.
 * Rules: label says "optional" when not required; button is disabled and its TEXT explains why (never a silent grey button);
 * errors are inline text, never Alert. date = YYYY-MM-DD, time = HH:mm (swap TextInput for a native picker inside this file only).
 */
export function FormSheet({ visible, title, sub, fields, cta, onSubmit, onClose, footer }: { visible: boolean; title: string; sub?: string; fields: Field[]; cta: string; onSubmit: (v: Record<string, string>) => Promise<string | void> | void; onClose: () => void; footer?: React.ReactNode }) {
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((f) => [
        f.key,
        f.initial ??
          (f.type === 'select'
            ? f.selectItems?.[0]?.value ?? f.options?.[0] ?? ''
            : ''),
      ]),
    ),
  );
  const [busy, setBusy] = useState(false); const [serverErr, setServerErr] = useState<string | null>(null);
  const block = useMemo(() => { for (const f of fields) { const x = (v[f.key] ?? '').trim(); if (f.required && !x) return `Fill ${f.label.toLowerCase()} to continue`; if (x && f.validate) { const e = f.validate(x, v); if (e) return e; } } return null; }, [v, fields]);
  const submit = async () => { setBusy(true); setServerErr(null); try { const r = await onSubmit(v); if (typeof r === 'string') setServerErr(r); } catch (e: any) { setServerErr(e?.message ?? 'Could not save. Try again.'); } finally { setBusy(false); } };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} sub={sub}>
      {fields.map(f => (
        <View key={f.key} style={{ marginTop: 10 }}>
          <Text style={{ color: B.muted, fontSize: 12, fontWeight: '700' }}>{f.label}{f.required ? '' : ' · optional'}</Text>
          {f.type === 'select'
            ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                {(f.selectItems ?? f.options?.map((o) => ({ value: o, label: o })) ?? []).map((o) => (
                  <Pressable
                    key={o.value}
                    onPress={() => setV({ ...v, [f.key]: o.value })}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 12,
                      backgroundColor: v[f.key] === o.value ? B.greenDark : B.bg,
                    }}
                  >
                    <Text style={{ color: v[f.key] === o.value ? B.onGreen : B.ink, fontWeight: '700' }}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
            )
            : <TextInput value={v[f.key]} onChangeText={t => setV({ ...v, [f.key]: t })} placeholder={f.placeholder} placeholderTextColor={B.muted} multiline={f.type === 'area'}
                keyboardType={f.type === 'number' ? 'decimal-pad' : 'default'} style={{ minHeight: f.type === 'area' ? 80 : 48, marginTop: 6, borderRadius: 14, backgroundColor: B.bg, paddingHorizontal: 14, color: B.ink }} />}
        </View>))}
      {serverErr ? <Text style={{ color: B.amber, marginTop: 10 }}>{serverErr}</Text> : null}
      <Btn kind="primary" label={busy ? 'Saving…' : block ?? cta} disabled={!!block || busy} onPress={submit} />
      {footer}
    </BottomSheet>);
}

/**
 * Anything that moves money, locks data, or can't be undone: Approve run, Mark paid, Deactivate, Unbind phone, Remove master item, Set up balances.
 * Always shows what will happen and what will NOT be possible afterwards.
 */
export function ConfirmSheet({ visible, title, sub, rows, warning, label, onConfirm, onClose }: { visible: boolean; title: string; sub?: string; rows?: [string, string][]; warning?: string; label: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} sub={sub}>
      {rows?.map(([k, val]) => <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}><Text style={{ color: B.muted }}>{k}</Text><Text style={{ fontWeight: '800', color: B.ink }}>{val}</Text></View>)}
      {warning ? <View style={{ backgroundColor: B.amberSoft, borderRadius: 14, padding: 12, marginTop: 8 }}><Text style={{ color: B.amber, fontWeight: '700' }}>{warning}</Text></View> : null}
      <View style={{ marginTop: 14 }}><SlideToConfirm label={label} onConfirm={() => { onClose(); onConfirm(); }} /></View>
    </BottomSheet>);
}

/** Simple toast hook: one line, 2.4s, no system Alert. Mount <ToastHost/> once at the HR shell root. */
export const toastBus = { listener: null as null | ((m: string) => void) };
export const toast = (m: string) => toastBus.listener?.(m);
export function ToastHost() {
  const [m, setM] = useState<string | null>(null);
  React.useEffect(() => { toastBus.listener = (x) => { setM(x); setTimeout(() => setM(null), 2400); }; return () => { toastBus.listener = null; }; }, []);
  return m ? <View accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 54, left: 16, right: 16, backgroundColor: B.greenDark, borderRadius: 16, padding: 14 }}><Text style={{ color: B.onGreen, fontWeight: '700' }}>{m}</Text></View> : null;
}
