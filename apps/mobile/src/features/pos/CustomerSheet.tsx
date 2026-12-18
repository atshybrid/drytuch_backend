/** CustomerSheet.tsx: step 2, pick or add a customer in a bottom sheet. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Check, Search, User, UserPlus } from './pos-icons';
import { Press, T, inr } from '../../ui/pos-primitives';
import { usePos, WALKIN, posCustomerMobile10, posCustomersMatch, type Customer } from './store';
import { usePosBridge } from './pos-bridge';
import { PosBottomSheet } from './PosBottomSheet';

function digitsOnly(s: string) {
  return s.replace(/\D/g, '').slice(0, 10);
}

export function CustomerSheet({
  visible,
  next,
  onClose,
  onDone,
  onAdvanceToReview,
  onDismissed,
}: {
  visible: boolean;
  next: boolean;
  onClose: () => void;
  onDone: () => void;
  /** Sales flow: close sheet and open Review (one tap) */
  onAdvanceToReview?: () => void;
  onDismissed?: () => void;
}) {
  const bridge = usePosBridge();
  const { s: st, d } = usePos();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [nm, setNm] = useState('');
  const [ph, setPh] = useState('');
  const [remote, setRemote] = useState<Customer[]>([]);
  const [searching, setSearching] = useState(false);
  const [lookupHint, setLookupHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const autoAdvancedRef = useRef(false);

  const mobile = digitsOnly(q);
  const hideWalkIn = mobile.length > 0;
  const phoneComplete = mobile.length === 10;

  const finishFlow = useCallback(() => {
    Keyboard.dismiss();
    if (next && onAdvanceToReview) {
      onAdvanceToReview();
      return;
    }
    onDone();
  }, [next, onAdvanceToReview, onDone]);

  useEffect(() => {
    if (!visible) {
      Keyboard.dismiss();
      return;
    }
    setAdding(false);
    setNm('');
    setPh('');
    setRemote([]);
    setLookupHint(null);
    setSaving(false);
    autoAdvancedRef.current = false;
    setQ('');
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    if (mobile.length < 3) {
      setRemote([]);
      if (mobile.length === 0) setLookupHint(null);
      if (mobile.length > 0 && mobile.length < 10) {
        setAdding(false);
        setLookupHint('Enter all 10 digits');
      }
      return;
    }
    const t = setTimeout(() => {
      setSearching(true);
      void bridge
        .lookupCustomers(mobile)
        .then((rows) => {
          setRemote(rows);
          if (mobile.length !== 10) {
            setLookupHint(rows.length ? `${rows.length} match(es) — keep typing mobile` : null);
            return;
          }
          if (rows.length === 1) {
            const picked = rows[0];
            d({ t: 'cust', c: picked });
            setAdding(false);
            setLookupHint(`${picked.n} found`);
            if (next && onAdvanceToReview && !autoAdvancedRef.current) {
              autoAdvancedRef.current = true;
              queueMicrotask(() => finishFlow());
            }
          } else if (rows.length === 0) {
            setPh(mobile);
            setAdding(true);
            setNm('');
            setLookupHint('New number — enter name and continue');
          } else {
            setAdding(false);
            setLookupHint('Tap the correct customer');
          }
        })
        .catch(() => setLookupHint('Could not search — check connection'))
        .finally(() => setSearching(false));
    }, 320);
    return () => clearTimeout(t);
  }, [mobile, visible, bridge, d, next, onAdvanceToReview, finishFlow]);

  const list = useMemo(() => {
    if (hideWalkIn) {
      const qLower = q.trim().toLowerCase();
      const local = st.customers.filter(
        (c) => !c.walkin && (!qLower || `${c.n} ${c.ph}`.toLowerCase().includes(qLower)),
      );
      const byId = new Map<number, Customer>();
      for (const c of local) byId.set(c.id, c);
      for (const c of remote) {
        if (!c.walkin) byId.set(c.id, c);
      }
      return [...byId.values()].filter((c) => !c.walkin);
    }
    const qLower = q.trim().toLowerCase();
    const local = st.customers.filter(
      (c) => !c.walkin && (!qLower || `${c.n} ${c.ph}`.toLowerCase().includes(qLower)),
    );
    return [WALKIN, ...local];
  }, [st.customers, q, remote, hideWalkIn]);

  const saveNewAndContinue = () => {
    const name = nm.trim();
    const mobileNum = digitsOnly(ph || mobile);
    if (!name) {
      setLookupHint('Enter customer name');
      return;
    }
    if (mobileNum.length !== 10) {
      setLookupHint('Enter a valid 10-digit mobile number');
      return;
    }
    setSaving(true);
    void bridge
      .quickCreateCustomer(name, mobileNum)
      .then((c) => {
        d({ t: 'addCust', c });
        setNm('');
        setPh('');
        setAdding(false);
        setQ('');
        setLookupHint(null);
        finishFlow();
      })
      .catch(() => setLookupHint('Could not save customer'))
      .finally(() => setSaving(false));
  };

  const selectCustomer = (c: Customer) => {
    d({ t: 'cust', c });
    Keyboard.dismiss();
    if (next && onAdvanceToReview) finishFlow();
  };

  const showMatchList = hideWalkIn && phoneComplete && !adding && list.length > 1;
  const showNewForm = hideWalkIn && phoneComplete && adding;
  const showWalkInBrowse = !hideWalkIn;
  const showPartialMatches = hideWalkIn && !phoneComplete && list.length > 0;
  const showContinueWalkIn = !hideWalkIn && next;

  return (
    <PosBottomSheet
      visible={visible}
      onClose={onClose}
      onDismissed={onDismissed}
      sheetStyle={[s.sheet, { paddingBottom: insets.bottom + 8, backgroundColor: T.surface }]}
    >
      <View style={s.shell}>
        <View style={s.grab} />
        <View style={s.sh}>
          <Text style={s.h3}>Select customer</Text>
          {next ? <Text style={s.mu}>Step 2 of 4</Text> : null}
        </View>
        <View style={s.search}>
          <Search size={20} color={T.muted} />
          <TextInput
            value={q}
            onChangeText={(t) => {
              const d10 = digitsOnly(t);
              setQ(d10.length > 0 ? d10 : t);
              autoAdvancedRef.current = false;
            }}
            placeholder="Mobile number (10 digits)"
            placeholderTextColor={T.muted}
            style={s.in}
            keyboardType="phone-pad"
            inputMode="numeric"
            maxLength={10}
          />
          {searching ? <ActivityIndicator size="small" color={T.honey} /> : null}
        </View>
        {lookupHint ? <Text style={s.hint}>{lookupHint}</Text> : null}

        <ScrollView
          style={s.list}
          contentContainerStyle={s.listContent}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {showWalkInBrowse
            ? list.map((c) => {
                const on = posCustomersMatch(st.cust, c);
                return (
                  <Press key={c.walkin ? 'walkin' : c.id} onPress={() => selectCustomer(c)} style={[s.cl, on && s.clOn]}>
                    <View style={s.av}>
                      {c.walkin ? <User size={18} color={T.leaf} /> : <Text style={s.avTx}>{c.n[0]}</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.nm}>{c.n}</Text>
                      <Text style={s.mu}>{c.ph}</Text>
                    </View>
                    {c.due > 0 ? (
                      <View style={s.due}>
                        <Text style={s.dueTx}>{inr(c.due)} due</Text>
                      </View>
                    ) : null}
                    {on ? (
                      <View style={s.ck}>
                        <Check size={14} color={T.honeyInk} strokeWidth={3} />
                      </View>
                    ) : (
                      <View style={s.ckSpacer} />
                    )}
                  </Press>
                );
              })
            : null}

          {showPartialMatches
            ? list.map((c) => {
                const on = posCustomersMatch(st.cust, c);
                return (
                  <Press key={c.id} onPress={() => selectCustomer(c)} style={[s.cl, on && s.clOn]}>
                    <View style={s.av}>
                      <Text style={s.avTx}>{c.n[0]}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.nm}>{c.n}</Text>
                      <Text style={s.mu}>{c.ph}</Text>
                    </View>
                    {on ? (
                      <View style={s.ck}>
                        <Check size={14} color={T.honeyInk} strokeWidth={3} />
                      </View>
                    ) : (
                      <View style={s.ckSpacer} />
                    )}
                  </Press>
                );
              })
            : null}

          {showMatchList
            ? list.map((c) => {
                const on = posCustomersMatch(st.cust, c);
                return (
                  <Press key={c.id} onPress={() => selectCustomer(c)} style={[s.cl, on && s.clOn]}>
                    <View style={s.av}>
                      <Text style={s.avTx}>{c.n[0]}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.nm}>{c.n}</Text>
                      <Text style={s.mu}>{c.ph}</Text>
                    </View>
                    {on ? (
                      <View style={s.ck}>
                        <Check size={14} color={T.honeyInk} strokeWidth={3} />
                      </View>
                    ) : (
                      <View style={s.ckSpacer} />
                    )}
                  </Press>
                );
              })
            : null}

          {phoneComplete && searching && !adding ? (
            <View style={s.waitRow}>
              <ActivityIndicator size="small" color={T.leaf} />
              <Text style={s.mu}>Looking up {mobile}…</Text>
            </View>
          ) : null}

          {showNewForm ? (
            <View style={s.newBlock}>
              <Text style={s.newMobileLabel}>{mobile}</Text>
              <TextInput
                value={nm}
                onChangeText={setNm}
                placeholder="Customer name"
                placeholderTextColor={T.muted}
                style={s.field}
                autoFocus
              />
              <Pressable
                onPress={saveNewAndContinue}
                disabled={saving || !nm.trim()}
                style={({ pressed }) => [
                  s.continueBtn,
                  pressed && s.continueBtnPressed,
                  (saving || !nm.trim()) && { opacity: 0.5 },
                ]}
              >
                <Text style={[s.btnTx, { color: T.honeyInk }]}>
                  {saving ? 'Saving…' : next ? 'Save & continue' : 'Save & select'}
                </Text>
                {next ? <ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} /> : null}
              </Pressable>
            </View>
          ) : null}

          {!hideWalkIn && !adding ? (
            <Press
              onPress={() => {
                setPh('');
                setNm('');
                setAdding(true);
              }}
              style={[s.cl, { borderStyle: 'dashed', borderColor: T.line, borderWidth: 1.5 }]}
            >
              <View style={[s.av, { backgroundColor: T.warnSoft }]}>
                <UserPlus size={18} color={T.honeyText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.nm}>Add new customer</Text>
                <Text style={s.mu}>Name and mobile</Text>
              </View>
            </Press>
          ) : null}

          {!hideWalkIn && adding ? (
            <View>
              <TextInput
                value={ph}
                onChangeText={(t) => setPh(digitsOnly(t))}
                placeholder="Mobile (10 digits)"
                keyboardType="phone-pad"
                inputMode="numeric"
                maxLength={10}
                placeholderTextColor={T.muted}
                style={s.field}
              />
              <TextInput
                value={nm}
                onChangeText={setNm}
                placeholder="Customer name"
                placeholderTextColor={T.muted}
                style={s.field}
              />
              <Press onPress={saveNewAndContinue} style={[s.btnSecondary, { backgroundColor: T.leaf }]}>
                <Text style={[s.btnTx, { color: '#fff', fontSize: 15 }]}>Save & select</Text>
              </Press>
            </View>
          ) : null}

          {showContinueWalkIn ? (
            <View style={s.footer}>
              <Pressable
                onPress={() => {
                  d({ t: 'cust', c: WALKIN });
                  finishFlow();
                }}
                style={({ pressed }) => [s.continueBtn, pressed && s.continueBtnPressed]}
                accessibilityRole="button"
                accessibilityLabel="Continue with walk-in"
              >
                <Text style={[s.btnTx, { color: T.honeyInk }]}>Continue with walk-in</Text>
                {next ? <ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} /> : null}
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </PosBottomSheet>
  );
}

const s = StyleSheet.create({
  sheet: { paddingHorizontal: 16, paddingTop: 10 },
  shell: { maxHeight: '100%' },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: T.line, alignSelf: 'center', marginBottom: 14 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  h3: { fontSize: 22, fontWeight: '800', color: T.ink },
  mu: { fontSize: 13, color: T.muted },
  hint: { fontSize: 12.5, color: T.honeyText, fontWeight: '600', marginBottom: 8 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: 8,
  },
  in: { flex: 1, color: T.ink, fontSize: 16, fontWeight: '600', letterSpacing: 0.5 },
  list: { flexGrow: 0, maxHeight: 420 },
  listContent: { paddingBottom: 8, flexGrow: 1 },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16, justifyContent: 'center' },
  newBlock: { marginTop: 4, gap: 4 },
  newMobileLabel: { fontSize: 15, fontWeight: '800', color: T.ink, letterSpacing: 0.5, marginBottom: 4 },
  cl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: T.bg,
    borderRadius: 18,
    padding: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  clOn: { borderColor: T.honey, backgroundColor: T.warnSoft },
  av: { width: 40, height: 40, borderRadius: 14, backgroundColor: T.leafSoft, alignItems: 'center', justifyContent: 'center' },
  avTx: { color: T.leaf, fontWeight: '800', fontSize: 16 },
  nm: { fontSize: 15, fontWeight: '700', color: T.ink },
  due: { backgroundColor: T.badSoft, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 },
  dueTx: { color: T.bad, fontSize: 11, fontWeight: '700' },
  ck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: T.honey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ckSpacer: { width: 24, height: 24 },
  field: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.bg,
    color: T.ink,
    borderRadius: 16,
    padding: 13,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: T.line,
    paddingTop: 12,
    marginTop: 4,
    zIndex: 2,
  },
  continueBtn: {
    borderRadius: 20,
    paddingVertical: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: T.honey,
    minHeight: 54,
  },
  continueBtnPressed: { opacity: 0.92 },
  btnSecondary: {
    borderRadius: 20,
    paddingVertical: 13,
    alignItems: 'center',
    marginBottom: 8,
  },
  btnTx: { fontSize: 17, fontWeight: '800' },
});
