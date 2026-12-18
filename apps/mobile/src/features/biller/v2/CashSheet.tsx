import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { B, inr, tabular } from './theme';
import { Cash, DENOMS } from './types';

function parseAmountInput(raw: string): number {
  const n = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

/** Open: simple ₹ input + Open button (₹0 allowed). Optional note counting. Close: notes + slide. */
export function CashSheet({
  visible,
  mode,
  reference,
  onClose,
  onConfirm,
  submitting,
}: {
  visible: boolean;
  mode: 'open' | 'close';
  reference: number;
  onClose: () => void;
  onConfirm: (total: number, cash: Cash) => void | Promise<void>;
  submitting?: boolean;
}) {
  const isClose = mode === 'close';
  const yesterdayClosed = reference;
  const [c, setC] = useState<Cash>({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 });
  const [amountText, setAmountText] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setC({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 });
    setAmountText('');
    setShowNotes(false);
    setBusy(false);
  }, [visible, mode]);

  const notesTotal = useMemo(() => DENOMS.reduce((a, d) => a + d * c[d], 0), [c]);
  const typedTotal = parseAmountInput(amountText);
  const total = isClose ? notesTotal : showNotes ? notesTotal : typedTotal;
  const diff = total - yesterdayClosed;

  const set = (d: (typeof DENOMS)[number], n: number) =>
    setC((s) => ({ ...s, [d]: Math.max(0, s[d] + n) }));

  const syncAmountFromNotes = () => {
    setAmountText(notesTotal > 0 ? String(notesTotal) : '');
  };

  const runConfirm = async () => {
    if (busy || submitting) return;
    setBusy(true);
    try {
      await onConfirm(total, c);
    } finally {
      setBusy(false);
    }
  };

  const working = busy || submitting;

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,18,12,.5)' }} onPress={onClose} />
      <View
        style={{
          maxHeight: '92%',
          backgroundColor: B.bg,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
        }}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 40,
            height: 4,
            borderRadius: 9,
            backgroundColor: B.line,
            marginTop: 8,
          }}
        />
        <View style={{ padding: 20, paddingBottom: 6 }}>
          <Text style={{ fontSize: 21, fontWeight: '800', color: B.ink }}>
            {isClose ? 'Close counter' : 'Open counter'}
          </Text>
          <Text style={{ color: B.muted, marginTop: 2 }}>
            {isClose
              ? `Count cash in drawer. Expected ${inr(reference)}.`
              : `Enter opening cash in drawer. Yesterday closed ${inr(reference)}.`}
          </Text>
        </View>

        <ScrollView style={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled">
          {!isClose ? (
            <>
              <Text style={{ fontSize: 13, fontWeight: '700', color: B.muted, marginBottom: 8 }}>
                Opening cash (₹)
              </Text>
              <TextInput
                value={amountText}
                onChangeText={(v) => setAmountText(v.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={B.muted}
                style={{
                  backgroundColor: B.surface,
                  borderWidth: 1,
                  borderColor: B.line,
                  borderRadius: 16,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 28,
                  fontWeight: '800',
                  color: B.ink,
                }}
              />
              <Text style={{ fontSize: 12, color: B.muted, marginTop: 8 }}>
                ₹0 is OK if the drawer is empty. You can bill after opening.
              </Text>
              <Pressable
                onPress={() => {
                  setShowNotes((v) => !v);
                  if (!showNotes) syncAmountFromNotes();
                }}
                style={{ marginTop: 14, paddingVertical: 8 }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: B.green }}>
                  {showNotes ? 'Hide note counting' : 'Count notes instead (optional)'}
                </Text>
              </Pressable>
            </>
          ) : null}

          {(isClose || showNotes) &&
            DENOMS.map((d) => (
              <View
                key={d}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  backgroundColor: B.surface,
                  borderWidth: 1,
                  borderColor: B.line,
                  borderRadius: 16,
                  padding: 8,
                  paddingLeft: 14,
                  marginBottom: 8,
                }}
              >
                <Text style={[{ fontSize: 17, fontWeight: '800', width: 54, color: B.ink }, tabular]}>
                  ₹{d}
                </Text>
                <Text style={[{ flex: 1, color: B.muted, fontSize: 13 }, tabular]}>
                  {c[d] ? `= ${inr(d * c[d])}` : ''}
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: B.bg,
                    borderRadius: 12,
                    padding: 3,
                  }}
                >
                  <Pressable onPress={() => set(d, -1)} accessibilityLabel={`Less ${d}`} style={sb}>
                    <Text style={sbt}>−</Text>
                  </Pressable>
                  <Text
                    style={[
                      { minWidth: 30, textAlign: 'center', fontWeight: '800', color: B.ink },
                      tabular,
                    ]}
                  >
                    {c[d]}
                  </Text>
                  <Pressable
                    onPress={() => {
                      set(d, 1);
                      if (!isClose) syncAmountFromNotes();
                    }}
                    accessibilityLabel={`More ${d}`}
                    style={sb}
                  >
                    <Text style={sbt}>+</Text>
                  </Pressable>
                </View>
              </View>
            ))}

          <View
            style={{
              backgroundColor: B.surface,
              borderWidth: 1,
              borderColor: B.line,
              borderRadius: 18,
              padding: 16,
              marginVertical: 4,
            }}
          >
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}
            >
              <Text style={{ color: B.muted, fontWeight: '600' }}>
                {isClose ? 'Counted cash' : 'Opening cash'}
              </Text>
              <Text style={[{ fontSize: 26, fontWeight: '800', color: B.ink }, tabular]}>
                {inr(total)}
              </Text>
            </View>
            {(isClose || total > 0 || yesterdayClosed > 0) && (
              <View
                style={{
                  alignSelf: 'flex-start',
                  marginTop: 8,
                  borderRadius: 99,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  backgroundColor: diff === 0 ? B.greenSoft : B.amberSoft,
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '700',
                    color: diff === 0 ? B.green : B.amber,
                  }}
                >
                  {diff === 0
                    ? isClose
                      ? 'Matches expected cash'
                      : 'Matches yesterday’s close'
                    : `${inr(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than ${isClose ? 'expected' : 'yesterday’s close'}`}
                </Text>
              </View>
            )}
          </View>
          <View style={{ height: 12 }} />
        </ScrollView>

        <View style={{ padding: 20, paddingBottom: 30, borderTopWidth: 1, borderTopColor: B.line }}>
          {!isClose ? (
            <Pressable
              onPress={() => void runConfirm()}
              disabled={working}
              style={{
                backgroundColor: B.green,
                borderRadius: 16,
                paddingVertical: 16,
                alignItems: 'center',
                opacity: working ? 0.65 : 1,
              }}
            >
              {working ? (
                <ActivityIndicator color={B.onGreen} />
              ) : (
                <Text style={{ color: B.onGreen, fontWeight: '800', fontSize: 17 }}>
                  Open counter · {inr(total)}
                </Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void runConfirm()}
              disabled={working || total <= 0}
              style={{
                backgroundColor: B.green,
                borderRadius: 16,
                paddingVertical: 16,
                alignItems: 'center',
                opacity: working || total <= 0 ? 0.55 : 1,
              }}
            >
              {working ? (
                <ActivityIndicator color={B.onGreen} />
              ) : (
                <Text style={{ color: B.onGreen, fontWeight: '800', fontSize: 17 }}>
                  {total > 0 ? `Close counter · ${inr(total)}` : 'Count cash to close counter'}
                </Text>
              )}
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const sb = {
  width: 34,
  height: 34,
  borderRadius: 10,
  backgroundColor: B.surface,
  alignItems: 'center',
  justifyContent: 'center',
} as const;
const sbt = { fontWeight: '800', fontSize: 17, color: B.ink } as const;
