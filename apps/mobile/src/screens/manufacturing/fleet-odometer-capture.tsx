import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FleetOdometerCamera,
  type FleetOdometerCameraHandle,
} from '../../components/fleet/fleet-odometer-camera';
import { OdometerWorkingModal } from '../../components/odometer-working-modal';
import { MaterialIcon } from '../../components/material-icon';
import { PrimaryButton } from '../../components/ui';
import { useFleetOdometerCapture } from '../../hooks/use-fleet-odometer-capture';
import type { FleetOdometerReadingType } from '../../lib/fleet-odometer-capture-service';
import { spacing } from '../../theme/design-tokens';
import { FleetVehicleDocStrip } from '../../features/fleet-odometer/FleetVehicleDocStrip';
import type { FleetVehicleDoc } from '../../features/fleet-odometer/types';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';

export type { FleetOdometerReadingType };

type Props = {
  retailBranchId: string;
  vehicleId: string;
  registrationNo: string;
  vehiclePhotoUrl?: string | null;
  readingType: FleetOdometerReadingType;
  logDate: string;
  lastKnownKm?: number;
  onSaved: (km: number) => void;
  onCancel: () => void;
};

const MFG_GREEN = '#15803d';
const MFG_RED = '#dc2626';

export function FleetOdometerCapture({
  retailBranchId,
  vehicleId,
  registrationNo,
  readingType,
  logDate,
  lastKnownKm = 0,
  onSaved,
  onCancel,
}: Props) {
  const insets = useSafeAreaInsets();
  const cameraHandle = useRef<FleetOdometerCameraHandle | null>(null);
  const [cameraLive, setCameraLive] = useState(true);
  const [vehicleDocs, setVehicleDocs] = useState<FleetVehicleDoc[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await manufacturingApi.fleetListVehicleDocuments(vehicleId);
        const data = unwrapData<{ documents?: Array<Record<string, unknown>> }>(res.data);
        if (cancelled) return;
        setVehicleDocs(
          (data.documents ?? []).map((raw) => ({
            id: String(raw.id ?? raw.docType ?? 'doc'),
            docType: String(raw.docType ?? 'OTHER'),
            documentNo: raw.documentNo != null ? String(raw.documentNo) : null,
            issuedOn: raw.issuedOn != null ? String(raw.issuedOn) : null,
            expiresOn: raw.expiresOn != null ? String(raw.expiresOn) : null,
            fileUrl: raw.fileUrl != null ? String(raw.fileUrl) : null,
            notes: raw.notes != null ? String(raw.notes) : null,
            expiryStatus: raw.expiryStatus as FleetVehicleDoc['expiryStatus'],
          })),
        );
      } catch {
        if (!cancelled) setVehicleDocs([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vehicleId]);

  const isEnd = readingType === 'DAY_END';
  const accent = isEnd ? MFG_RED : MFG_GREEN;
  const readingLabel =
    readingType === 'DAY_START'
      ? 'Day start'
      : readingType === 'DAY_END'
        ? 'Day end'
        : readingType.replace('_', ' ');

  const {
    working,
    blockingModal,
    saving,
    busyMessage,
    photoUri,
    status,
    candidates,
    selectedKm,
    setSelectedKm,
    ocrText,
    ocrEngine,
    canRetry,
    captureAndRead,
    saveReading,
    resetForRescan,
  } = useFleetOdometerCapture({
    vehicleId,
    retailBranchId,
    logDate,
    readingType,
    lastKnownKm,
    onSaved,
  });

  const inReview = candidates.length > 0;

  const onScanPress = () => {
    const snap = cameraHandle.current?.takeSnapshot;
    if (!snap) return;
    void captureAndRead(snap);
  };

  const onRescan = () => {
    resetForRescan();
    setCameraLive(true);
  };

  useEffect(() => {
    if (photoUri) setCameraLive(false);
  }, [photoUri]);

  return (
    <View style={styles.root}>
      <View style={styles.cameraArea}>
        {photoUri && !cameraLive ? (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <FleetOdometerCamera active={cameraLive && !photoUri} cameraRef={cameraHandle} />
        )}

        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <Pressable onPress={onCancel} style={styles.backBtn} hitSlop={12}>
            <MaterialIcon name="arrow-left" size={22} color="#fff" />
          </Pressable>
          <View style={styles.topMeta}>
            <Text style={styles.topTitle}>{readingLabel}</Text>
            <Text style={styles.topSub}>{registrationNo} · {logDate}</Text>
          </View>
        </View>

        {!inReview ? (
          <View style={styles.frameOverlay} pointerEvents="none">
            <View style={[styles.frameBox, { borderColor: accent }]} />
            <Text style={styles.frameHint}>Align digits in the box, then tap Scan odometer</Text>
          </View>
        ) : null}
      </View>

      <ScrollView
        style={styles.panelScroll}
        contentContainerStyle={[styles.panel, { paddingBottom: insets.bottom + spacing.md }]}
        keyboardShouldPersistTaps="handled"
      >
        <FleetVehicleDocStrip plate={registrationNo} documents={vehicleDocs} />
        {!blockingModal ? <Text style={styles.status}>{status}</Text> : null}
        {ocrEngine ? (
          <Text style={styles.engine}>
            Scan: {ocrEngine === 'mlkit' ? 'On-device ML Kit' : ocrEngine}
          </Text>
        ) : null}
        {ocrText && inReview ? (
          <Text style={styles.rawOcr} numberOfLines={2}>
            Detected text: {ocrText.slice(0, 120)}
            {ocrText.length > 120 ? '…' : ''}
          </Text>
        ) : null}

        {inReview ? (
          <>
            <Text style={styles.pickLabel}>Select odometer reading</Text>
            <View style={styles.kmRow}>
              {candidates.map((km) => {
                const on = selectedKm === km;
                return (
                  <Pressable
                    key={km}
                    onPress={() => setSelectedKm(km)}
                    disabled={working}
                    style={({ pressed }) => [
                      styles.kmPill,
                      {
                        borderColor: accent,
                        backgroundColor: on ? `${accent}18` : '#f8fafc',
                        opacity: pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.kmText, { color: accent }]}>
                      {km.toLocaleString('en-IN')} km
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <PrimaryButton
              label={
                selectedKm != null
                  ? `Save ${selectedKm.toLocaleString('en-IN')} km`
                  : 'Save reading'
              }
              onPress={saveReading}
              loading={saving}
              disabled={working || selectedKm == null}
              style={{ marginTop: spacing.sm }}
            />
            <PrimaryButton
              label="Scan again"
              variant="ghost"
              onPress={onRescan}
              disabled={working}
              style={{ marginTop: spacing.xs }}
            />
            <Text style={styles.pickLabel}>Or type reading (km)</Text>
            <TextInput
              style={styles.manualKmInput}
              keyboardType="number-pad"
              placeholder="e.g. 45230"
              placeholderTextColor="#94a3b8"
              value={selectedKm != null && !candidates.includes(selectedKm) ? String(selectedKm) : ''}
              onChangeText={(t) => {
                const n = Number(t.replace(/\D/g, ''));
                setSelectedKm(n > 0 ? n : null);
              }}
              editable={!working}
            />
          </>
        ) : (
          <>
            {!photoUri ? (
              <PrimaryButton
                label="Scan odometer"
                onPress={onScanPress}
                disabled={working}
                style={{ marginTop: spacing.sm }}
              />
            ) : null}
            {canRetry && photoUri ? (
              <>
                <Text style={styles.pickLabel}>OCR missed digits — type closing km</Text>
                <TextInput
                  style={styles.manualKmInput}
                  keyboardType="number-pad"
                  placeholder="Enter odometer km"
                  placeholderTextColor="#94a3b8"
                  value={selectedKm != null ? String(selectedKm) : ''}
                  onChangeText={(t) => {
                    const n = Number(t.replace(/\D/g, ''));
                    setSelectedKm(n > 0 ? n : null);
                  }}
                  editable={!working}
                />
                <PrimaryButton
                  label={
                    selectedKm != null
                      ? `Save ${selectedKm.toLocaleString('en-IN')} km`
                      : 'Save reading'
                  }
                  onPress={saveReading}
                  loading={saving}
                  disabled={working || selectedKm == null}
                  style={{ marginTop: spacing.sm }}
                />
              </>
            ) : null}
            {canRetry ? (
              <PrimaryButton
                label="Scan again"
                variant="ghost"
                onPress={onRescan}
                disabled={working}
                style={{ marginTop: spacing.xs }}
              />
            ) : null}
          </>
        )}

        <PrimaryButton
          label="Cancel"
          variant="ghost"
          onPress={onCancel}
          disabled={working}
          style={{ marginTop: spacing.xs }}
        />
      </ScrollView>

      <OdometerWorkingModal visible={blockingModal} message={busyMessage} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  cameraArea: { flex: 1, position: 'relative' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    zIndex: 2,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topMeta: { marginLeft: 12, flex: 1 },
  topTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  topSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  frameOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  frameBox: {
    width: '100%',
    aspectRatio: 2.2,
    maxHeight: '42%',
    borderWidth: 3,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  frameHint: {
    marginTop: 12,
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    textShadowColor: '#000',
    textShadowRadius: 6,
  },
  panelScroll: {
    maxHeight: 340,
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  panel: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  status: { fontSize: 15, color: '#334155', lineHeight: 22, fontWeight: '500' },
  engine: { fontSize: 12, color: '#64748b', marginTop: 4 },
  rawOcr: { fontSize: 12, color: '#94a3b8', marginTop: 6, fontFamily: 'monospace' },
  pickLabel: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginTop: spacing.sm },
  kmRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  kmPill: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  kmText: { fontSize: 16, fontWeight: '700' },
  manualKmInput: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
});
