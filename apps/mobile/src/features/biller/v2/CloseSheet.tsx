import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { B, inr, tabular } from './theme';
import { Bill, Cash, DENOMS, Manager } from './types';

export const sum = (b: Bill[]) => b.reduce((a, x) => a + x.amount, 0);

function parseAmountInput(raw: string): number {
  const n = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

export function ManagerAvatar({ m, size = 40 }: { m: Manager; size?: number }) {
  const ini = m.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return m.photoUrl ? (
    <Image source={{ uri: m.photoUrl }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: B.slate,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.36 }}>{ini}</Text>
    </View>
  );
}

const Row = ({
  dot,
  l,
  note,
  v,
  strong,
}: {
  dot?: string;
  l: string;
  note?: string;
  v: string;
  strong?: boolean;
}) => (
  <View
    style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
      borderTopWidth: strong ? 2 : 0,
      borderTopColor: B.ink,
      marginTop: strong ? 4 : 0,
    }}
  >
    {dot ? <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: dot }} /> : null}
    <Text style={{ flex: 1, fontWeight: '600', color: B.ink }}>{l}</Text>
    {note ? <Text style={{ color: B.muted, fontWeight: '600', fontSize: 12.5 }}>{note}</Text> : null}
    <Text style={[{ fontWeight: '800', color: strong ? B.green : B.ink, fontSize: strong ? 18 : 14 }, tabular]}>
      {v}
    </Text>
  </View>
);

const Box = ({ children }: { children: React.ReactNode }) => (
  <View
    style={{
      backgroundColor: B.surface,
      borderWidth: 1,
      borderColor: B.line,
      borderRadius: 20,
      padding: 16,
      marginBottom: 10,
    }}
  >
    {children}
  </View>
);

const Cap = ({ t }: { t: string }) => (
  <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted, marginBottom: 4 }}>
    {t.toUpperCase()}
  </Text>
);

type Props = {
  visible: boolean;
  bills: Bill[];
  openingCash: number;
  managers: Manager[];
  defaultManagerId?: string | null;
  onClose: () => void;
  onSend: (counted: number, cash: Cash, managerId: string) => void | Promise<void>;
};

export function CloseSheet({
  visible,
  bills,
  openingCash,
  managers,
  defaultManagerId,
  onClose,
  onSend,
}: Props) {
  const cashBills = bills.filter((b) => b.mode === 'Cash');
  const upi = sum(bills.filter((b) => b.mode === 'UPI'));
  const card = sum(bills.filter((b) => b.mode === 'Card'));
  const expected = openingCash + sum(cashBills);
  const [c, setC] = useState<Cash>({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 });
  const [amountText, setAmountText] = useState('');
  const [mi, setMi] = useState(0);
  const [pickManager, setPickManager] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setC({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 });
    setAmountText(expected > 0 ? String(expected) : '');
    setSending(false);
    const idx = defaultManagerId ? managers.findIndex((m) => m.id === defaultManagerId) : 0;
    setMi(idx >= 0 ? idx : 0);
  }, [visible, defaultManagerId, managers, expected]);

  const submitHandover = async () => {
    if (total <= 0 || sending || !mgr) return;
    setSending(true);
    try {
      await Promise.resolve(onSend(total, c, mgr.id));
    } finally {
      setSending(false);
    }
  };

  const notesTotal = DENOMS.reduce((a, d) => a + d * c[d], 0);
  const typedTotal = parseAmountInput(amountText);
  const total = notesTotal > 0 ? notesTotal : typedTotal;
  const diff = total - expected;
  const mgr = managers[mi] ?? managers[0];
  const first = mgr?.name.split(' ')[0] ?? 'manager';
  const set = (d: (typeof DENOMS)[number], n: number) => setC((s) => ({ ...s, [d]: Math.max(0, s[d] + n) }));

  if (!visible || !mgr) {
    return null;
  }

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
          <Text style={{ fontSize: 21, fontWeight: '800', color: B.ink }}>Close counter</Text>
          <Text style={{ color: B.muted, marginTop: 2 }}>
            Settle today’s sales and hand the cash to your manager.
          </Text>
        </View>
        <ScrollView style={{ paddingHorizontal: 20 }}>
          <Box>
            <Cap t="Today’s sales" />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={[{ fontSize: 24, fontWeight: '800', color: B.ink }, tabular]}>{inr(sum(bills))}</Text>
              <Text style={{ color: B.muted, fontSize: 12.5 }}>{bills.length} bills</Text>
            </View>
            <Row dot={B.green} l="Cash" note="Hand over" v={inr(sum(cashBills))} />
            <Row dot={B.copper} l="UPI" note="Paid to bank" v={inr(upi)} />
            <Row dot={B.slate} l="Card" note="Paid to bank" v={inr(card)} />
          </Box>
          <Box>
            <Cap t="Cash to hand over" />
            <Row l="Opening cash" note="start of day" v={inr(openingCash)} />
            <Row l="Cash sales" note={`${cashBills.length} bills`} v={`+ ${inr(sum(cashBills))}`} />
            <Row l="Expected in drawer" v={inr(expected)} strong />
          </Box>
          <Text
            style={{
              fontSize: 12,
              fontWeight: '800',
              letterSpacing: 1.2,
              color: B.muted,
              marginVertical: 8,
              marginLeft: 2,
            }}
          >
            COUNT YOUR CASH
          </Text>
          <Text style={{ color: B.muted, fontSize: 12.5, marginBottom: 8, marginLeft: 2 }}>
            Enter total cash in the drawer, or count notes below. Pre-filled with expected {inr(expected)}.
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
              fontSize: 22,
              fontWeight: '800',
              color: B.ink,
              marginBottom: 10,
            }}
          />
          <Pressable
            onPress={() => setAmountText(expected > 0 ? String(expected) : '')}
            style={{
              alignSelf: 'flex-start',
              marginBottom: 12,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 99,
              backgroundColor: B.greenSoft,
            }}
          >
            <Text style={{ fontWeight: '700', fontSize: 12.5, color: B.green }}>
              Use expected {inr(expected)}
            </Text>
          </Pressable>
          {DENOMS.map((d) => (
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
              <Text style={[{ fontSize: 17, fontWeight: '800', width: 54, color: B.ink }, tabular]}>₹{d}</Text>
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
                <Text style={[{ minWidth: 30, textAlign: 'center', fontWeight: '800', color: B.ink }, tabular]}>
                  {c[d]}
                </Text>
                <Pressable onPress={() => set(d, 1)} accessibilityLabel={`More ${d}`} style={sb}>
                  <Text style={sbt}>+</Text>
                </Pressable>
              </View>
            </View>
          ))}
          <Box>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ color: B.muted, fontWeight: '600' }}>Counted cash</Text>
              <Text style={[{ fontSize: 26, fontWeight: '800', color: B.ink }, tabular]}>{inr(total)}</Text>
            </View>
            {total > 0 ? (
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
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: diff === 0 ? B.green : B.amber }}>
                  {diff === 0
                    ? 'Matches expected cash'
                    : `${inr(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than expected`}
                </Text>
              </View>
            ) : null}
          </Box>
          <View style={{ height: 8 }} />
        </ScrollView>
        <View style={{ padding: 20, paddingBottom: 30, borderTopWidth: 1, borderTopColor: B.line }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: B.surface,
              borderWidth: 1,
              borderColor: B.line,
              borderRadius: 18,
              padding: 10,
              marginBottom: 12,
            }}
          >
            <ManagerAvatar m={mgr} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: B.muted, fontSize: 11.5, fontWeight: '700' }}>Hand over to</Text>
              <Text style={{ fontSize: 15, fontWeight: '800', color: B.ink }}>{mgr.name}</Text>
              <Text style={{ color: B.muted, fontSize: 12.5 }}>{mgr.role}</Text>
            </View>
            {managers.length > 1 ? (
              <Pressable
                onPress={() => setPickManager(true)}
                style={{
                  height: 32,
                  paddingHorizontal: 12,
                  borderRadius: 99,
                  backgroundColor: B.greenSoft,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontWeight: '700', fontSize: 12.5, color: B.green }}>Change</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => void submitHandover()}
            disabled={total <= 0 || sending}
            style={{
              backgroundColor: B.green,
              borderRadius: 16,
              paddingVertical: 16,
              alignItems: 'center',
              opacity: total <= 0 || sending ? 0.55 : 1,
            }}
            accessibilityRole="button"
            accessibilityLabel={
              total > 0 ? `Submit ${inr(total)} to ${mgr.name}` : `Enter cash amount (expected ${inr(expected)})`
            }
          >
            {sending ? (
              <ActivityIndicator color={B.onGreen} />
            ) : (
              <Text style={{ color: B.onGreen, fontWeight: '800', fontSize: 17, textAlign: 'center' }}>
                {total > 0
                  ? `Submit handover · ${inr(total)} to ${first}`
                  : `Enter cash amount (expected ${inr(expected)})`}
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      <Modal transparent visible={pickManager} animationType="fade" onRequestClose={() => setPickManager(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(8,18,12,.45)', justifyContent: 'flex-end' }}
          onPress={() => setPickManager(false)}
        >
          <Pressable
            style={{
              backgroundColor: B.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: 32,
            }}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={{ fontSize: 17, fontWeight: '800', color: B.ink, marginBottom: 12 }}>
              Select manager
            </Text>
            {managers.map((m, i) => (
              <Pressable
                key={m.id}
                onPress={() => {
                  setMi(i);
                  setPickManager(false);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: B.line,
                }}
              >
                <ManagerAvatar m={m} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', color: B.ink }}>{m.name}</Text>
                  <Text style={{ color: B.muted, fontSize: 12.5 }}>{m.role}</Text>
                </View>
                {mi === i ? <Text style={{ fontWeight: '800', color: B.green }}>✓</Text> : null}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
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
