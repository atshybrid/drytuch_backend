import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MfgIcon } from '../../components/mfg-icons';
import { B, tabular } from './theme';
import { REASONS, Reason, ReturnData, ReturnRecord, SubmitPayload } from './types';

type Props = {
  data: ReturnData;
  query: string;
  onSubmit: (p: SubmitPayload) => Promise<void>;
  bottomInset?: number;
  /** Stock hub tab: hide duplicate title copy (search + tabs already in chrome). */
  compact?: boolean;
};

const ST: Record<ReturnRecord['status'], [string, string, string]> = {
  pending: ['Pending approval', B.amberSoft, B.amber],
  approved: ['Approved', B.greenSoft, B.green],
  received: ['Received', B.greenSoft, B.green],
  rejected: ['Rejected', B.redSoft, B.red],
};

export function ReturnToDepotScreen({
  data,
  query,
  onSubmit,
  bottomInset = 0,
  compact = false,
}: Props) {
  const [tab, setTab] = useState<'new' | 'my'>('new');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<Reason | ''>('');
  const [notes, setNotes] = useState('');
  const [sheet, setSheet] = useState<null | 'review' | 'info' | 'reason'>(null);
  const scrollRef = useRef<ScrollView>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentBanner, setSentBanner] = useState<string | null>(null);

  const items = useMemo(
    () => data.items.filter((i) => (i.name + i.sku).toLowerCase().includes(query.toLowerCase())),
    [data.items, query],
  );
  const lines = data.items.filter((i) => (qty[i.id] || 0) > 0);
  const units = lines.reduce((a, i) => a + qty[i.id], 0);
  const canSubmit = units > 0 && !!reason;
  const pending = data.returns.filter((r) => r.status === 'pending' || r.status === 'approved').length;

  const onFooterPress = () => {
    if (units <= 0) return;
    if (!reason) {
      setSheet('reason');
      return;
    }
    setSheet('review');
  };

  const scrollToReason = () => {
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  const setQ = (id: string, v: number, max: number) =>
    setQty((s) => ({ ...s, [id]: Math.max(0, Math.min(max, v)) }));

  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit({
        lines: lines.map((i) => ({ itemId: i.id, qty: qty[i.id] })),
        reason: reason as Reason,
        notes: notes.trim() || undefined,
      });
      setQty({});
      setReason('');
      setNotes('');
      setSheet(null);
      setSentBanner(`Sent to ${data.approverLabel} for approval`);
      setTab('my');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, flexShrink: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: compact ? 8 : 0,
          paddingBottom: 24 + (tab === 'new' ? 130 + bottomInset : bottomInset),
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {sentBanner ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: B.greenDark,
              borderRadius: 14,
              padding: 12,
              marginBottom: 10,
            }}
          >
            <MfgIcon name="check" size={20} color={B.onGreen} />
            <Text style={{ flex: 1, color: B.onGreen, fontWeight: '700', fontSize: 13 }}>{sentBanner}</Text>
            <Pressable onPress={() => setSentBanner(null)} hitSlop={8}>
              <Text style={{ color: B.onGreen, fontWeight: '800' }}>×</Text>
            </Pressable>
          </View>
        ) : null}
        {!compact ? (
          <>
            <Text style={{ fontSize: 24, fontWeight: '800', color: B.ink, letterSpacing: -0.4, marginTop: 4 }}>
              Return to depot
            </Text>
            <Text style={{ color: B.muted, lineHeight: 20, marginTop: 2, marginBottom: 12 }}>
              Send unsold or damaged stock back. Stock moves only after approval.
            </Text>
          </>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: B.surface,
            borderWidth: 1,
            borderColor: B.line,
            borderRadius: 18,
            padding: 12,
            gap: 6,
            marginBottom: 12,
          }}
        >
          {['Submit', 'Approve', 'Depot'].map((l, i) => (
            <React.Fragment key={l}>
              {i > 0 && <View style={{ flex: 1, height: 2, backgroundColor: B.track }} />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: B.greenSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: B.green }}>{i + 1}</Text>
                </View>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: B.ink }}>{l}</Text>
              </View>
            </React.Fragment>
          ))}
          <Pressable
            onPress={() => setSheet('info')}
            accessibilityLabel="Who approves?"
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              backgroundColor: B.greenSoft,
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: 4,
            }}
          >
            <MfgIcon name="info" size={18} color={B.green} />
          </Pressable>
        </View>
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: B.surface,
            borderWidth: 1,
            borderColor: B.line,
            borderRadius: 14,
            padding: 3,
            marginBottom: 12,
          }}
        >
          {([['new', 'New return'], ['my', 'My returns']] as const).map(([k, l]) => (
            <Pressable
              key={k}
              onPress={() => setTab(k)}
              style={{
                flex: 1,
                height: 38,
                borderRadius: 11,
                flexDirection: 'row',
                gap: 6,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: tab === k ? B.greenSoft : 'transparent',
              }}
            >
              <Text style={{ fontWeight: '700', color: tab === k ? B.green : B.muted }}>{l}</Text>
              {k === 'my' && pending > 0 ? (
                <View
                  style={{
                    minWidth: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: B.amber,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 5,
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{pending}</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
        {tab === 'new' ? (
          <>
            {!compact ? <Cap t="Items to return" /> : null}
            {items.length === 0 && (
              <Empty
                t={data.items.length === 0 ? 'No stock to return' : 'No match'}
                s={data.items.length === 0 ? 'Nothing on hand at this branch.' : 'Try another name or SKU.'}
              />
            )}
            {items.map((i) => {
              const q = qty[i.id] || 0;
              return (
                <View
                  key={i.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    backgroundColor: q ? B.greenSoft : B.surface,
                    borderWidth: 1,
                    borderColor: q ? B.green : B.line,
                    borderRadius: 20,
                    padding: 12,
                    paddingLeft: 14,
                    marginBottom: 10,
                    opacity: i.onHand ? 1 : 0.55,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.4, color: B.muted }}>
                      {i.sku}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '800', color: B.ink }}>
                      {i.name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                      <Text style={[{ fontSize: 12.5, color: B.muted }, tabular]}>
                        On hand{' '}
                        <Text style={{ color: B.ink, fontWeight: '800' }}>{i.onHand}</Text>
                      </Text>
                      {i.onHand > 0 && q < i.onHand ? (
                        <Pressable onPress={() => setQ(i.id, i.onHand, i.onHand)} hitSlop={8}>
                          <Text
                            style={{
                              color: B.green,
                              fontWeight: '800',
                              fontSize: 12.5,
                              textDecorationLine: 'underline',
                            }}
                          >
                            Return all
                          </Text>
                        </Pressable>
                      ) : null}
                      {q > 0 && q === i.onHand ? (
                        <Text style={{ color: B.green, fontWeight: '800', fontSize: 12.5 }}>All returning</Text>
                      ) : null}
                    </View>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: B.bg,
                      borderRadius: 14,
                      padding: 3,
                    }}
                  >
                    <Step label="−" disabled={!q} onPress={() => setQ(i.id, q - 1, i.onHand)} a11y={`Less ${i.name}`} />
                    <Text
                      style={[
                        { minWidth: 34, textAlign: 'center', fontWeight: '800', fontSize: 16, color: B.ink },
                        tabular,
                      ]}
                    >
                      {q}
                    </Text>
                    <Step
                      label="+"
                      disabled={q >= i.onHand}
                      onPress={() => setQ(i.id, q + 1, i.onHand)}
                      a11y={`More ${i.name}`}
                    />
                  </View>
                </View>
              );
            })}
            <Cap t="Reason" />
            {!reason && units > 0 ? (
              <Text style={{ color: B.amber, fontWeight: '700', fontSize: 12, marginBottom: 8 }}>
                Required — pick a reason below or tap the bottom button
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {REASONS.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setReason(reason === r ? '' : r)}
                  style={{
                    height: 36,
                    paddingHorizontal: 14,
                    borderRadius: 99,
                    justifyContent: 'center',
                    backgroundColor: reason === r ? B.greenSoft : B.surface,
                    borderWidth: 1,
                    borderColor: reason === r ? B.green : B.line,
                  }}
                >
                  <Text style={{ fontWeight: '700', fontSize: 13, color: reason === r ? B.green : B.muted }}>
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Add a note (optional)"
              placeholderTextColor={B.muted}
              multiline
              style={{
                marginTop: 10,
                minHeight: 48,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: B.line,
                backgroundColor: B.surface,
                padding: 12,
                color: B.ink,
                textAlignVertical: 'top',
              }}
            />
          </>
        ) : (
          <>
            {data.returns.length === 0 && <Empty t="No returns yet" s="Your submitted returns show here." />}
            {data.returns.map((r) => (
              <ReturnCard key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
            ))}
          </>
        )}
      </ScrollView>
      {tab === 'new' ? (
        <View
          style={{
            padding: 16,
            paddingTop: 10,
            paddingBottom: 16 + bottomInset,
            backgroundColor: B.bg,
            borderTopWidth: 1,
            borderTopColor: B.line,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text style={[{ fontSize: 13, color: B.muted }, tabular]}>
              <Text style={{ color: B.ink, fontWeight: '800' }}>{lines.length}</Text>{' '}
              {lines.length === 1 ? 'item' : 'items'} ·{' '}
              <Text style={{ color: B.ink, fontWeight: '800' }}>{units}</Text> units
            </Text>
            {units > 0 ? (
              <Pressable onPress={() => setQty({})}>
                <Text style={{ color: B.green, fontWeight: '800' }}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            disabled={units <= 0}
            onPress={onFooterPress}
            accessibilityRole="button"
            style={{
              height: 54,
              borderRadius: 18,
              flexDirection: 'row',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: units <= 0 ? B.track : canSubmit ? B.green : B.greenDark,
            }}
          >
            <MfgIcon name="archive" size={20} color={units <= 0 ? B.muted : B.onGreen} />
            <Text style={{ fontSize: 16, fontWeight: '800', color: units <= 0 ? B.muted : B.onGreen }}>
              {units <= 0
                ? 'Select items to return'
                : reason
                  ? 'Review & submit'
                  : 'Choose a reason'}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <Sheet
        visible={sheet === 'reason'}
        onClose={() => setSheet(null)}
        title="Return reason"
        sub="Required before you can submit for approval."
        footer={
          <Pressable
            disabled={!reason}
            onPress={() => {
              setSheet(null);
              if (!reason) void scrollToReason();
            }}
            style={{
              height: 54,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: reason ? B.green : B.track,
              opacity: reason ? 1 : 0.85,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: reason ? B.onGreen : B.muted }}>
              {reason ? 'Continue' : 'Select a reason above'}
            </Text>
          </Pressable>
        }
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {REASONS.map((r) => (
            <Pressable
              key={r}
              onPress={() => {
                setReason(r);
              }}
              style={{
                height: 40,
                paddingHorizontal: 16,
                borderRadius: 99,
                justifyContent: 'center',
                backgroundColor: reason === r ? B.greenSoft : B.surface,
                borderWidth: 1,
                borderColor: reason === r ? B.green : B.line,
              }}
            >
              <Text style={{ fontWeight: '700', fontSize: 14, color: reason === r ? B.green : B.muted }}>{r}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Add a note (optional)"
          placeholderTextColor={B.muted}
          multiline
          style={{
            minHeight: 48,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: B.line,
            backgroundColor: B.surface,
            padding: 12,
            color: B.ink,
            textAlignVertical: 'top',
          }}
        />
      </Sheet>
      <Sheet
        visible={sheet === 'review'}
        onClose={() => setSheet(null)}
        title="Review return"
        sub="Check quantities before sending for approval."
        footer={
          <Pressable
            disabled={busy}
            onPress={() => void submit()}
            style={{
              height: 54,
              borderRadius: 18,
              flexDirection: 'row',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: B.green,
              opacity: busy ? 0.6 : 1,
            }}
          >
            <MfgIcon name="archive" size={20} color={B.onGreen} />
            <Text style={{ fontSize: 16, fontWeight: '800', color: B.onGreen }}>Submit for approval</Text>
          </Pressable>
        }
      >
        <View style={box}>
          {lines.map((i) => (
            <Ln key={i.id} l={i.name} v={`${qty[i.id]} of ${i.onHand}`} />
          ))}
          <Ln l="Total units" v={String(units)} />
          <Ln l="Reason" v={reason} />
          {notes.trim() ? <Ln l="Note" v={notes.trim()} /> : null}
        </View>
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
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: B.slate,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800' }}>
              {data.approverLabel
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)}
            </Text>
          </View>
          <View>
            <Text style={{ color: B.muted, fontSize: 11.5, fontWeight: '700' }}>Goes to</Text>
            <Text style={{ fontSize: 14.5, fontWeight: '800', color: B.ink }}>{data.approverLabel}</Text>
          </View>
        </View>
      </Sheet>
      <Sheet
        visible={sheet === 'info'}
        onClose={() => setSheet(null)}
        title="Who approves?"
        sub="Stock leaves your outlet only after approval."
        footer={
          <Pressable
            onPress={() => setSheet(null)}
            style={{
              height: 54,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: B.green,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: B.onGreen }}>Got it</Text>
          </Pressable>
        }
      >
        <View style={box}>
          {[
            ['You submit', 'Pick items and a reason. Nothing moves yet.'],
            [
              'Admin approves',
              'Factory outlet: manufacturing admin on web. Child company outlet: child admin on web.',
            ],
            ['Depot receives', 'Stock leaves your outlet and shows in Received on the depot side.'],
          ].map(([t, s], i) => (
            <View
              key={t}
              style={{
                flexDirection: 'row',
                gap: 12,
                paddingVertical: 12,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: B.line,
              }}
            >
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: B.greenSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontWeight: '800', color: B.green }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', color: B.ink }}>{t}</Text>
                <Text style={{ color: B.muted, lineHeight: 19 }}>{s}</Text>
              </View>
            </View>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const box = {
  backgroundColor: B.surface,
  borderWidth: 1,
  borderColor: B.line,
  borderRadius: 18,
  paddingHorizontal: 14,
  paddingVertical: 6,
  marginBottom: 10,
} as const;

const Cap = ({ t }: { t: string }) => (
  <Text
    style={{
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1.2,
      color: B.muted,
      marginTop: 14,
      marginBottom: 8,
      marginLeft: 2,
    }}
  >
    {t.toUpperCase()}
  </Text>
);

const Empty = ({ t, s }: { t: string; s: string }) => (
  <View style={{ alignItems: 'center', padding: 30 }}>
    <Text style={{ fontSize: 16, fontWeight: '800', color: B.ink }}>{t}</Text>
    <Text style={{ color: B.muted, marginTop: 4 }}>{s}</Text>
  </View>
);

const Ln = ({ l, v }: { l: string; v: string }) => (
  <View
    style={{
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 8,
      borderTopWidth: 1,
      borderTopColor: B.line,
      gap: 12,
    }}
  >
    <Text style={{ color: B.muted }}>{l}</Text>
    <Text style={[{ fontWeight: '800', color: B.ink, flexShrink: 1, textAlign: 'right' }, tabular]}>{v}</Text>
  </View>
);

const Step = ({
  label,
  onPress,
  disabled,
  a11y,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  a11y: string;
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityLabel={a11y}
    style={{
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: B.surface,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: disabled ? 0.35 : 1,
    }}
  >
    <Text style={{ fontWeight: '800', fontSize: 18, color: B.ink }}>{label}</Text>
  </Pressable>
);

function Sheet({
  visible,
  onClose,
  title,
  sub,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  sub: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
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
          style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 9, backgroundColor: B.line, marginTop: 8 }}
        />
        <View style={{ padding: 20, paddingBottom: 6 }}>
          <Text style={{ fontSize: 21, fontWeight: '800', color: B.ink }}>{title}</Text>
          <Text style={{ color: B.muted, marginTop: 2 }}>{sub}</Text>
        </View>
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>{children}</View>
        <View style={{ padding: 20, paddingBottom: 30, borderTopWidth: 1, borderTopColor: B.line }}>{footer}</View>
      </View>
    </Modal>
  );
}

function ReturnCard({
  r,
  open,
  onToggle,
}: {
  r: ReturnRecord;
  open: boolean;
  onToggle: () => void;
}) {
  const [label, bg, fg] = ST[r.status] ?? ST.pending;
  const rej = r.status === 'rejected';
  const st = r.status === 'pending' ? 1 : r.status === 'approved' ? 2 : 3;
  const u = r.lines.reduce((a, l) => a + l.qty, 0);
  const steps: [string, 'd' | 'c' | 'x' | ''][] = [
    ['Submitted', 'd'],
    [rej ? 'Rejected' : 'Approved', rej ? 'x' : st >= 2 ? 'd' : 'c'],
    ['Depot received', st >= 3 ? 'd' : st === 2 ? 'c' : ''],
  ];
  return (
    <View
      style={{
        backgroundColor: B.surface,
        borderWidth: 1,
        borderColor: B.line,
        borderRadius: 20,
        marginBottom: 10,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={onToggle}
        accessibilityState={{ expanded: open }}
        style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={{ flex: 1 }}>
          <Text style={[{ fontSize: 15, fontWeight: '800', color: B.ink }, tabular]}>{r.no}</Text>
          <Text style={[{ color: B.muted, fontSize: 12.5, marginTop: 2 }, tabular]}>
            {r.when} · {u} units · {r.lines.length} {r.lines.length === 1 ? 'item' : 'items'}
          </Text>
        </View>
        <View
          style={{
            height: 26,
            paddingHorizontal: 10,
            borderRadius: 13,
            backgroundColor: bg,
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', color: fg }}>{label}</Text>
        </View>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
          <View style={{ flexDirection: 'row', marginTop: 4, marginBottom: 12 }}>
            {steps.map(([l, s], k) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                {k > 0 ? (
                  <View
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: '50%',
                      width: '100%',
                      height: 2,
                      backgroundColor: s === 'd' || s === 'x' ? (s === 'x' ? B.track : B.green) : B.track,
                    }}
                  />
                ) : null}
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: s === 'd' ? B.green : s === 'x' ? B.red : s === 'c' ? B.surface : B.track,
                    borderWidth: s === 'c' ? 2 : 0,
                    borderColor: B.amber,
                  }}
                >
                  {s === 'd' ? <MfgIcon name="check" size={12} color={B.onGreen} /> : null}
                  {s === 'x' ? <Text style={{ color: '#fff', fontWeight: '800' }}>×</Text> : null}
                </View>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: s ? B.ink : B.muted }}>{l}</Text>
              </View>
            ))}
          </View>
          {r.lines.map((l) => (
            <Ln key={l.name} l={l.name} v={String(l.qty)} />
          ))}
          {r.by ? <Ln l={r.by} v="" /> : null}
          {r.rejectReason ? (
            <View style={{ marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: B.redSoft }}>
              <Text style={{ color: B.red, fontWeight: '600' }}>{r.rejectReason}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
