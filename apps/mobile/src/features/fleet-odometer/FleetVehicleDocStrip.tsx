import React, { useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcon } from '../../components/material-icon';
import { B } from './theme';
import type { FleetVehicleDoc } from './types';
import {
  FLEET_DOC_SLOTS,
  fleetDocSlotTitle,
  fleetDocStatusColor,
  resolveFleetDocMediaUrl,
  type FleetDocSlotKey,
} from './fleet-vehicle-docs';

type Props = {
  plate: string;
  documents: FleetVehicleDoc[];
};

export function FleetVehicleDocStrip({ plate, documents }: Props) {
  const insets = useSafeAreaInsets();
  const [preview, setPreview] = useState<{ slot: FleetDocSlotKey; doc: FleetVehicleDoc } | null>(null);

  const openSlot = (slotKey: FleetDocSlotKey, doc: FleetVehicleDoc | undefined) => {
    if (!doc) {
      Alert.alert(fleetDocSlotTitle(slotKey), 'Not uploaded yet. HQ can add this on web → Fleet → vehicle → Documents.');
      return;
    }
    setPreview({ slot: slotKey, doc });
  };

  const mediaUrl = preview ? resolveFleetDocMediaUrl(preview.doc.fileUrl) : null;

  return (
    <>
      <View style={styles.row}>
        <Text style={styles.label}>Vehicle docs</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {FLEET_DOC_SLOTS.map((slot) => {
            const doc = slot.find(documents);
            const hasFile = Boolean(doc?.fileUrl?.trim());
            const status = doc?.expiryStatus;
            const tint = doc ? fleetDocStatusColor(status) : B.muted;
            return (
              <Pressable
                key={slot.key}
                onPress={() => openSlot(slot.key, doc)}
                accessibilityLabel={`${fleetDocSlotTitle(slot.key)}${doc ? '' : ', not uploaded'}`}
                style={({ pressed }) => [
                  styles.chip,
                  doc && { borderColor: tint },
                  hasFile && { backgroundColor: `${tint}14` },
                  !doc && styles.chipEmpty,
                  pressed && { opacity: 0.88 },
                ]}
              >
                <MaterialIcon name={slot.icon as 'file-document-outline'} size={18} color={doc ? tint : B.muted} />
                <Text style={[styles.chipTx, { color: doc ? tint : B.muted }]}>{slot.shortLabel}</Text>
                {status === 'expired' ? <View style={[styles.dot, { backgroundColor: '#dc2626' }]} /> : null}
                {status === 'expiring' ? <View style={[styles.dot, { backgroundColor: '#b7791f' }]} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <Modal visible={preview != null} animationType="slide" onRequestClose={() => setPreview(null)}>
        <View style={[styles.sheet, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{preview ? fleetDocSlotTitle(preview.slot) : ''}</Text>
              <Text style={styles.sheetSub}>{plate}</Text>
            </View>
            <Pressable onPress={() => setPreview(null)} style={styles.close} hitSlop={12}>
              <MaterialIcon name="close" size={22} color={B.ink} />
            </Pressable>
          </View>

          {preview?.doc.documentNo ? (
            <Text style={styles.meta}>
              No. <Text style={styles.metaBold}>{preview.doc.documentNo}</Text>
            </Text>
          ) : null}
          {preview?.doc.expiresOn ? (
            <Text style={[styles.meta, preview.doc.expiryStatus === 'expired' && { color: '#dc2626' }]}>
              Valid till {preview.doc.expiresOn}
              {preview.doc.expiryStatus === 'expired' ? ' · Expired' : ''}
              {preview.doc.expiryStatus === 'expiring' ? ' · Expiring soon' : ''}
            </Text>
          ) : null}
          {preview?.doc.notes ? <Text style={styles.notes}>{preview.doc.notes}</Text> : null}

          {mediaUrl ? (
            <>
              <ScrollView style={styles.previewScroll} maximumZoomScale={3} minimumZoomScale={1}>
                <Image source={{ uri: mediaUrl }} style={styles.previewImg} resizeMode="contain" />
              </ScrollView>
              <Pressable
                onPress={() => void Linking.openURL(mediaUrl)}
                style={styles.openBtn}
              >
                <MaterialIcon name="open-in-new" size={18} color={B.onGreen} />
                <Text style={styles.openBtnTx}>Open full document</Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.noFile}>
              <MaterialIcon name="file-upload-outline" size={36} color={B.muted} />
              <Text style={styles.noFileTx}>Details saved — scan not attached yet.</Text>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 10, marginBottom: 4 },
  label: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, color: B.muted, marginBottom: 6, textTransform: 'uppercase' },
  strip: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: B.line,
    backgroundColor: B.surface,
    position: 'relative',
  },
  chipEmpty: { opacity: 0.55 },
  chipTx: { fontSize: 12, fontWeight: '800' },
  dot: { position: 'absolute', top: 4, right: 4, width: 7, height: 7, borderRadius: 4 },
  sheet: { flex: 1, backgroundColor: B.bg, paddingHorizontal: 16 },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: B.ink },
  sheetSub: { fontSize: 13, color: B.muted, marginTop: 2 },
  close: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: B.surface,
    borderWidth: 1,
    borderColor: B.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { fontSize: 14, color: B.muted, marginBottom: 4 },
  metaBold: { fontWeight: '800', color: B.ink },
  notes: { fontSize: 13, color: B.muted, marginBottom: 10 },
  previewScroll: { flex: 1, marginTop: 8, borderRadius: 16, backgroundColor: '#0f172a' },
  previewImg: { width: '100%', height: 420 },
  openBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 14,
    backgroundColor: B.green,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  openBtnTx: { color: B.onGreen, fontWeight: '800', fontSize: 15 },
  noFile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 40 },
  noFileTx: { color: B.muted, fontSize: 14, textAlign: 'center', maxWidth: 280 },
});
