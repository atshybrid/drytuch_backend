import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MaterialIcon } from '../../components/material-icon';
import { B, tabular } from './theme';
import { fmtKm } from './fleetStats';
import type { ReadingKind } from './types';

type Props = {
  visible: boolean;
  kind: ReadingKind;
  plate: string;
  vehicleType: string;
  minKm: number;
  startKm?: number;
  onCapture: () => Promise<number[]>;
  onSave: (km: number) => Promise<void>;
  onClose: () => void;
};

export function ReadingSheet({
  visible,
  kind,
  plate,
  vehicleType,
  minKm,
  startKm,
  onCapture,
  onSave,
  onClose,
}: Props) {
  const [det, setDet] = useState<number[] | null>(null);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setDet(null);
      setVal('');
      setBusy(false);
      setSaveErr(null);
    }
  }, [visible]);

  const n = parseInt(val.replace(/\D/g, ''), 10);
  const has = !Number.isNaN(n);
  const bad = has && n < minKm;
  const ok = has && !bad;

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,18,12,.5)' }} onPress={onClose} />
      <View style={{ maxHeight: '92%', backgroundColor: B.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 9, backgroundColor: B.line, marginTop: 8 }} />
        <View style={{ padding: 20, paddingBottom: 6 }}>
          <Text style={{ fontSize: 21, fontWeight: '800', color: B.ink }}>
            {kind === 'start' ? 'Start' : 'End'} reading
          </Text>
          <Text style={{ color: B.muted, marginTop: 2 }}>{plate} · {vehicleType}</Text>
        </View>
        <ScrollView style={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled">
          <View
            style={{
              height: 150,
              borderRadius: 20,
              backgroundColor: '#0B1410',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            <Text
              style={[
                { fontSize: 34, fontWeight: '800', letterSpacing: 5, color: '#CFE9D7', opacity: det ? 1 : 0.2 },
                tabular,
              ]}
            >
              {String(det?.[0] ?? 0).padStart(6, '0')}
            </Text>
            <Text style={{ position: 'absolute', bottom: 10, color: 'rgba(255,255,255,.65)', fontWeight: '600' }}>
              {det ? 'Dashboard photo captured' : 'Point at the odometer and capture'}
            </Text>
          </View>
          {det ? (
            <>
              <Text style={{ fontWeight: '800', color: B.ink, marginBottom: 8 }}>Detected km (tap the right one)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {det.map((x) => (
                  <Pressable
                    key={x}
                    onPress={() => setVal(String(x))}
                    style={{
                      height: 44,
                      paddingHorizontal: 16,
                      borderRadius: 14,
                      justifyContent: 'center',
                      backgroundColor: n === x ? B.greenSoft : B.surface,
                      borderWidth: 1,
                      borderColor: n === x ? B.green : B.line,
                    }}
                  >
                    <Text style={[{ fontWeight: '800', fontSize: 16, color: n === x ? B.green : B.ink }, tabular]}>
                      {fmtKm(x)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <Pressable
              onPress={async () => {
                setSaveErr(null);
                try {
                  setDet(await onCapture());
                } catch (e) {
                  setSaveErr(e instanceof Error ? e.message : 'Capture failed');
                  setDet(null);
                }
              }}
              style={{
                height: 50,
                borderRadius: 16,
                backgroundColor: B.green,
                flexDirection: 'row',
                gap: 8,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <MaterialIcon name="camera-outline" size={20} color={B.onGreen} />
              <Text style={{ fontWeight: '800', fontSize: 15.5, color: B.onGreen }}>Capture dashboard photo</Text>
            </Pressable>
          )}
          <Text style={{ fontWeight: '800', color: B.ink, marginTop: 4, marginBottom: 8 }}>Or type km</Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: B.surface,
              borderWidth: 1,
              borderColor: B.line,
              borderRadius: 16,
              paddingHorizontal: 14,
              height: 54,
            }}
          >
            <TextInput
              value={has ? fmtKm(n) : ''}
              onChangeText={(t) => setVal(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              placeholder={fmtKm(minKm)}
              placeholderTextColor={B.muted}
              style={[{ flex: 1, fontSize: 20, fontWeight: '800', color: B.ink }, tabular]}
            />
            <Text style={{ color: B.muted, fontWeight: '700' }}>km</Text>
          </View>
          {bad ? (
            <Msg
              bad
              t={`Must be at least ${fmtKm(minKm)} km (${kind === 'start' ? 'last approved reading' : 'start reading'}).`}
            />
          ) : null}
          {ok ? (
            <Msg
              t={
                kind === 'end' && startKm != null
                  ? `Driven today: ${fmtKm(n - startKm)} km`
                  : `${fmtKm(n - minKm)} km since last approved reading`
              }
            />
          ) : null}
          {saveErr ? <Msg bad t={saveErr} /> : null}
          <View style={{ height: 12 }} />
        </ScrollView>
        <View style={{ padding: 20, paddingBottom: 30, borderTopWidth: 1, borderTopColor: B.line }}>
          <Pressable
            disabled={!ok || busy}
            onPress={async () => {
              setBusy(true);
              setSaveErr(null);
              try {
                await onSave(n);
              } catch (e) {
                setSaveErr(e instanceof Error ? e.message : 'Save failed — try again');
              } finally {
                setBusy(false);
              }
            }}
            style={{
              height: 54,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: ok ? B.green : B.track,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: ok ? B.onGreen : B.muted }}>
              Save {kind === 'start' ? 'start' : 'end'} reading
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const Msg = ({ t, bad }: { t: string; bad?: boolean }) => (
  <View
    style={{
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      backgroundColor: bad ? B.amberSoft : B.greenSoft,
    }}
  >
    <Text style={{ fontWeight: '700', fontSize: 13, color: bad ? B.amber : B.green }}>{t}</Text>
  </View>
);
