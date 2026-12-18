import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MaterialIcon } from '../../components/material-icon';
import { B, tabular } from './theme';
import { OpsTask, SaveLog } from './types';

type Props = {
  visible: boolean;
  task: OpsTask;
  dateLabel: string;
  timeLabel: string;
  nextLabel: string;
  onPickPhoto: () => Promise<string | null>;
  onSave: (p: SaveLog) => Promise<void>;
  onClose: () => void;
};

export function LogSheet({
  visible,
  task,
  dateLabel,
  timeLabel,
  nextLabel,
  onPickPhoto,
  onSave,
  onClose,
}: Props) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [chk, setChk] = useState<number[]>([]);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPhotos([]);
    setChk([]);
    setAmount('');
    setNote('');
    setBusy(false);
  }, [visible, task.id]);

  const needPhoto = task.requiresPhoto !== false;
  const needAmount = task.requiresAmount === true;
  const hy = task.category === 'Hygiene';
  const ok =
    (!needPhoto || photos.length > 0) && (!needAmount || (amount.trim() && Number(amount) >= 0));

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,18,12,.5)' }} onPress={onClose} />
      <View style={{ maxHeight: '92%', backgroundColor: B.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 9, backgroundColor: B.line, marginTop: 8 }} />
        <View style={{ padding: 20, paddingBottom: 6 }}>
          <Text style={{ fontSize: 21, fontWeight: '800', color: B.ink }}>Log {hy ? 'cleaning' : 'work'}</Text>
          <Text style={{ color: B.muted, marginTop: 2 }}>{task.name} · {task.frequency}</Text>
        </View>
        <ScrollView style={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[['Date', dateLabel], ['Time', timeLabel]].map(([l, v]) => (
              <View
                key={l}
                style={{
                  flex: 1,
                  backgroundColor: B.surface,
                  borderWidth: 1,
                  borderColor: B.line,
                  borderRadius: 14,
                  padding: 10,
                  paddingHorizontal: 12,
                }}
              >
                <Text style={{ color: B.muted, fontWeight: '700', fontSize: 11.5 }}>{l}</Text>
                <Text style={[{ fontWeight: '800', color: B.ink }, tabular]}>{v}</Text>
              </View>
            ))}
          </View>
          <Cap t={`Photos  ${photos.length}`} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            {photos.map((u, i) => (
              <View key={`${u}-${i}`}>
                <Image source={{ uri: u }} style={{ width: 84, height: 84, borderRadius: 16 }} />
                <Pressable
                  onPress={() => setPhotos((p) => p.filter((_, k) => k !== i))}
                  accessibilityLabel="Remove photo"
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: B.ink,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MaterialIcon name="close" size={14} color="#fff" />
                </Pressable>
              </View>
            ))}
            {photos.length < 4 && (
              <Pressable
                onPress={async () => {
                  const u = await onPickPhoto();
                  if (u) setPhotos((p) => [...p, u]);
                }}
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderStyle: 'dashed',
                  borderColor: B.green,
                  backgroundColor: B.greenSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                }}
              >
                {photos.length ? (
                  <MaterialIcon name="plus" size={20} color={B.green} />
                ) : (
                  <MaterialIcon name="camera-outline" size={20} color={B.green} />
                )}
                <Text style={{ fontWeight: '800', fontSize: 12, color: B.green }}>Add photo</Text>
              </Pressable>
            )}
          </View>
          {needPhoto && !photos.length ? (
            <Text style={{ color: B.amber, fontWeight: '700', fontSize: 12.5, marginTop: -4, marginBottom: 10 }}>
              At least one photo is required for the audit trail.
            </Text>
          ) : null}
          {hy && task.checklist ? (
            <>
              <Cap t={`Checklist  ${chk.length}/${task.checklist.length}`} />
              {task.checklist.map((c, i) => {
                const on = chk.includes(i);
                return (
                  <Pressable
                    key={c}
                    onPress={() => setChk((s) => (on ? s.filter((x) => x !== i) : [...s, i]))}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      backgroundColor: on ? B.greenSoft : B.surface,
                      borderWidth: 1,
                      borderColor: on ? B.green : B.line,
                      borderRadius: 14,
                      padding: 12,
                      marginBottom: 8,
                    }}
                  >
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 8,
                        borderWidth: 2,
                        borderColor: on ? B.green : B.line,
                        backgroundColor: on ? B.green : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {on ? <MaterialIcon name="check" size={14} color={B.onGreen} /> : null}
                    </View>
                    <Text style={{ fontWeight: '600', color: B.ink }}>{c}</Text>
                  </Pressable>
                );
              })}
            </>
          ) : (
            <>
              <Cap t={needAmount ? 'Amount' : 'Amount (optional)'} />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: B.surface,
                  borderWidth: 1,
                  borderColor: B.line,
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  height: 48,
                  marginBottom: 10,
                }}
              >
                <Text style={{ color: B.muted, fontWeight: '700' }}>₹</Text>
                <TextInput
                  value={amount}
                  onChangeText={(t) => setAmount(t.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={B.muted}
                  style={[{ flex: 1, fontSize: 16, fontWeight: '700', color: B.ink }, tabular]}
                />
              </View>
            </>
          )}
          <Cap t="Note (optional)" />
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            placeholder="Anything to report?"
            placeholderTextColor={B.muted}
            style={{
              minHeight: 56,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: B.line,
              backgroundColor: B.surface,
              padding: 12,
              color: B.ink,
              textAlignVertical: 'top',
            }}
          />
          <View style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: B.greenSoft, marginBottom: 12 }}>
            <Text style={{ color: B.green, fontWeight: '700', fontSize: 13 }}>{nextLabel}</Text>
          </View>
        </ScrollView>
        <View style={{ padding: 20, paddingBottom: 30, borderTopWidth: 1, borderTopColor: B.line }}>
          <Pressable
            disabled={!ok || busy}
            onPress={async () => {
              setBusy(true);
              try {
                await onSave({
                  taskId: task.id,
                  photoUris: photos,
                  checklistDone: hy ? chk.length : undefined,
                  amount: amount ? Number(amount) : undefined,
                  note: note.trim() || undefined,
                });
              } finally {
                setBusy(false);
              }
            }}
            style={{
              height: 52,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: ok ? B.green : B.track,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: ok ? B.onGreen : B.muted }}>Save entry</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const Cap = ({ t }: { t: string }) => (
  <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted, marginBottom: 8, marginTop: 4 }}>
    {t.toUpperCase()}
  </Text>
);
