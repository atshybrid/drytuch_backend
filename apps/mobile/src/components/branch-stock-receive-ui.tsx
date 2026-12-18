import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MfgIcon } from './mfg-icons';
import { StockStatusBadge } from './stock-ui';
import { TRADE_DESK } from './branch-trade-dashboard-ui';
import { radius, spacing } from '../theme/design-tokens';
import type { ReceiveLine } from '../screens/manufacturing/stock/stock-types';

export function ReceiveStockHeader({
  transferNo,
  status,
  fromLabel,
  onBack,
  title = 'Receive Stock',
  subtitle = 'Tap on an item to enter received quantity',
}: {
  transferNo: string;
  status: string;
  fromLabel: string;
  onBack: () => void;
  title?: string;
  subtitle?: string;
}) {
  return (
    <>
      <View style={styles.headerRow}>
        <Pressable onPress={onBack} hitSlop={8}>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <MfgIcon name="chevron-down" size={22} color={TRADE_DESK.text} />
          </View>
        </Pressable>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <MfgIcon name="scan" size={22} color={TRADE_DESK.primary} />
      </View>
      <View style={styles.transferCard}>
        <View style={[styles.truckIcon, { backgroundColor: '#ffedd5' }]}>
          <MfgIcon name="truck" size={24} color={TRADE_DESK.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.transferNo}>{transferNo}</Text>
          <StockStatusBadge status={status} />
          <Text style={styles.fromLine}>From {fromLabel}</Text>
        </View>
      </View>
    </>
  );
}

export function ReceiveStatsBar({
  items,
  totalQty,
  received,
  damaged,
  requestedQty,
}: {
  items: number;
  totalQty: number;
  received: number;
  damaged: number;
  /** Original branch ask — can exceed qty on this delivery. */
  requestedQty?: number;
}) {
  const requested = requestedQty != null && requestedQty > 0 ? requestedQty : totalQty;
  const cells = [
    { label: 'Items', value: String(items), icon: 'cube' as const, color: '#2563eb' },
    { label: 'Requested', value: String(requested), icon: 'document' as const, color: '#0891b2' },
    { label: 'Received', value: String(received), icon: 'check' as const, color: '#16a34a' },
    { label: 'Damaged', value: String(damaged), icon: 'warning' as const, color: '#dc2626' },
  ];
  return (
    <View style={styles.statsBar}>
      {cells.map((c) => (
        <View key={c.label} style={styles.statCell}>
          <MfgIcon name={c.icon} size={16} color={c.color} />
          <Text style={styles.statVal}>{c.value}</Text>
          <Text style={styles.statLbl}>{c.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function ReceiveLineCard({
  line,
  onPress,
  readOnly = false,
}: {
  line: ReceiveLine;
  onPress: () => void;
  readOnly?: boolean;
}) {
  const pending = !line.saved;
  const showReceipt = readOnly && (line.receivedQty > 0 || line.damageQty > 0);
  return (
    <Pressable onPress={onPress} disabled={readOnly} style={[styles.lineCard, readOnly && { opacity: 1 }]}>
      <View style={styles.thumb}>
        {line.imageUrl ? (
          <Image source={{ uri: line.imageUrl }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={22} color={TRADE_DESK.muted} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.lineName} numberOfLines={2}>{line.productName}</Text>
        {line.variantName ? <Text style={styles.lineSku}>{line.variantName}</Text> : null}
        {readOnly ? (
          showReceipt ? (
            <Text style={styles.lineSku}>
              Received {line.receivedQty}
              {line.damageQty > 0 ? ` · damaged ${line.damageQty}` : ''}
            </Text>
          ) : (
            <Text style={styles.lineSku}>Qty {line.dispatchedQty}</Text>
          )
        ) : (
          <View style={[styles.pendingPill, !pending && styles.donePill]}>
            <Text style={[styles.pendingText, !pending && styles.doneText]}>{pending ? 'PENDING' : 'SAVED'}</Text>
          </View>
        )}
      </View>
      <View style={styles.orderedBox}>
        <Text style={styles.orderedLbl}>
          {showReceipt ? 'Requested' : readOnly ? 'Requested' : 'Sent'}
        </Text>
        <Text style={styles.orderedVal}>{line.dispatchedQty}</Text>
      </View>
      {!readOnly ? <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} /> : null}
    </Pressable>
  );
}

export function ReceiveItemSheet({
  visible,
  line,
  onClose,
  onSave,
}: {
  visible: boolean;
  line: ReceiveLine | null;
  onClose: () => void;
  onSave: (patch: Partial<ReceiveLine>) => void;
}) {
  const [goodQty, setGoodQty] = useState(0);
  const [damaged, setDamaged] = useState(false);
  const [damageQty, setDamageQty] = useState(0);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<Array<{ uri: string; name: string; type: string }>>([]);

  React.useEffect(() => {
    if (!line || !visible) return;
    const ordered = line.dispatchedQty;
    const dmg = line.damageQty;
    const good = Math.max(0, line.receivedQty - dmg);
    setGoodQty(good > 0 ? good : ordered);
    setDamageQty(dmg);
    setDamaged(dmg > 0);
    setNote(line.damageNote);
    setPhotos(line.damagePhotos ?? []);
  }, [line, visible]);

  const ordered = line?.dispatchedQty ?? 0;

  const setGoodWithBalance = (nextGood: number) => {
    const g = Math.min(ordered, Math.max(0, nextGood));
    setGoodQty(g);
    setDamageQty(ordered - g);
    setDamaged(ordered - g > 0);
  };

  const setDamageWithBalance = (nextDamage: number) => {
    const d = Math.min(ordered, Math.max(0, nextDamage));
    setDamageQty(d);
    setGoodQty(ordered - d);
    setDamaged(d > 0);
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const name = asset.fileName ?? `damage-${Date.now()}.jpg`;
    setPhotos((p) => [...p, { uri: asset.uri, name, type: asset.mimeType ?? 'image/jpeg' }]);
  };

  if (!line) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.sheetBg} onPress={onClose}>
        <Pressable style={styles.sheetCard} onPress={(e) => e.stopPropagation()}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Receive Item</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <MfgIcon name="minus" size={22} color={TRADE_DESK.muted} />
            </Pressable>
          </View>
          <Text style={styles.sheetProduct}>{line.productName}</Text>
          <Text style={styles.sheetOrdered}>Ordered quantity: {ordered}</Text>

          <Text style={styles.fieldLabel}>Received quantity (good stock) *</Text>
          <View style={styles.stepRow}>
            <Pressable onPress={() => setGoodWithBalance(goodQty - 1)} style={styles.stepBtn}>
              <MfgIcon name="minus" size={18} color={TRADE_DESK.text} />
            </Pressable>
            <Text style={styles.stepVal}>{goodQty}</Text>
            <Pressable
              onPress={() => setGoodWithBalance(goodQty + 1)}
              style={[styles.stepBtn, styles.stepBtnPrimary]}
            >
              <MfgIcon name="add" size={18} color="#fff" />
            </Pressable>
          </View>
          <Text style={styles.fieldLabel}>Sent qty: {ordered} · Good + damaged must equal sent</Text>

          <Text style={styles.fieldLabel}>Any damaged items?</Text>
          <View style={styles.toggleRow}>
            <Pressable
              onPress={() => { setDamaged(false); setDamageWithBalance(0); }}
              style={[styles.toggle, !damaged && styles.toggleOn]}
            >
              <MfgIcon name="check" size={16} color={!damaged ? '#fff' : TRADE_DESK.text} />
              <Text style={[styles.toggleText, !damaged && styles.toggleTextOn]}>No damage</Text>
            </Pressable>
            <Pressable
              onPress={() => { setDamaged(true); if (damageQty === 0) setDamageWithBalance(1); }}
              style={[styles.toggle, damaged && styles.toggleDanger]}
            >
              <MfgIcon name="warning" size={16} color={damaged ? '#fff' : TRADE_DESK.text} />
              <Text style={[styles.toggleText, damaged && styles.toggleTextOn]}>Damaged</Text>
            </Pressable>
          </View>

          {damaged ? (
            <>
              <Text style={styles.fieldLabel}>Damaged quantity *</Text>
              <View style={styles.stepRow}>
                <Pressable onPress={() => setDamageWithBalance(damageQty - 1)} style={styles.stepBtn}>
                  <MfgIcon name="minus" size={18} color={TRADE_DESK.text} />
                </Pressable>
                <Text style={styles.stepVal}>{damageQty}</Text>
                <Pressable
                  onPress={() => setDamageWithBalance(damageQty + 1)}
                  style={[styles.stepBtn, styles.stepBtnDanger]}
                >
                  <MfgIcon name="add" size={18} color="#fff" />
                </Pressable>
              </View>
              <Text style={styles.fieldLabel}>Damage proof</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                {photos.map((p, i) => (
                  <View key={p.uri} style={styles.photoThumb}>
                    <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFillObject} />
                    <Pressable style={styles.photoRemove} onPress={() => setPhotos((arr) => arr.filter((_, j) => j !== i))}>
                      <Text style={{ color: '#fff', fontWeight: '800' }}>×</Text>
                    </Pressable>
                  </View>
                ))}
                <Pressable style={styles.photoAdd} onPress={() => void pickPhoto()}>
                  <MfgIcon name="add" size={24} color={TRADE_DESK.primary} />
                  <Text style={styles.photoAddText}>Add photo</Text>
                </Pressable>
              </ScrollView>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Damage note (optional)"
                placeholderTextColor={TRADE_DESK.muted}
                multiline
                maxLength={200}
                style={styles.noteInput}
              />
            </>
          ) : null}

          <View style={styles.summaryBox}>
            <Text style={styles.balanceLine}>
              Good {goodQty} + Damaged {damageQty} = Sent {ordered}
            </Text>
            <Text style={styles.summaryGood}>{goodQty} will be added to stock</Text>
            {damageQty > 0 ? <Text style={styles.summaryBad}>{damageQty} marked as damaged</Text> : null}
          </View>

          <Pressable
            style={styles.saveBtn}
            onPress={() => {
              if (goodQty + damageQty !== ordered) return;
              onSave({
                receivedQty: goodQty + damageQty,
                damageQty,
                damageNote: note,
                damagePhotos: photos,
                saved: true,
              });
            }}
          >
            <Text style={styles.saveBtnText}>Save & next item</Text>
            <MfgIcon name="chevron-right" size={18} color="#fff" />
          </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md },
  title: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  subtitle: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 },
  transferCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: TRADE_DESK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: spacing.md,
  },
  truckIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  transferNo: { fontWeight: '800', fontSize: 16, color: TRADE_DESK.text },
  fromLine: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 6 },
  statsBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },
  statCell: {
    width: '47%',
    backgroundColor: TRADE_DESK.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 10,
    alignItems: 'flex-start',
  },
  statVal: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  statLbl: { fontSize: 10, color: TRADE_DESK.muted },
  lineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 12,
    marginBottom: 10,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.bg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineName: { fontWeight: '800', fontSize: 14, color: TRADE_DESK.text },
  lineSku: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  pendingPill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#ffedd5',
  },
  donePill: { backgroundColor: '#dcfce7' },
  pendingText: { fontSize: 9, fontWeight: '800', color: '#c2410c' },
  doneText: { color: '#15803d' },
  orderedBox: { alignItems: 'center', paddingHorizontal: 8 },
  orderedLbl: { fontSize: 9, color: TRADE_DESK.muted },
  orderedVal: { fontWeight: '800', color: TRADE_DESK.text },
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheetCard: {
    backgroundColor: TRADE_DESK.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.lg,
    maxHeight: '92%',
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  sheetProduct: { fontWeight: '800', marginTop: 12, color: TRADE_DESK.text },
  sheetOrdered: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 },
  fieldLabel: { marginTop: spacing.md, fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 8 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnPrimary: { backgroundColor: TRADE_DESK.primary, borderColor: TRADE_DESK.primary },
  stepBtnDanger: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  stepVal: { fontSize: 24, fontWeight: '800', color: TRADE_DESK.text, minWidth: 48, textAlign: 'center' },
  remainHint: { textAlign: 'center', color: '#dc2626', fontSize: 11, marginTop: 6 },
  toggleRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  toggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  toggleOn: { backgroundColor: TRADE_DESK.primary, borderColor: TRADE_DESK.primary },
  toggleDanger: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  toggleText: { fontWeight: '700', color: TRADE_DESK.text, fontSize: 12 },
  toggleTextOn: { color: '#fff' },
  err: { color: '#dc2626', fontSize: 11, marginTop: 6 },
  photoThumb: { width: 72, height: 72, borderRadius: 10, marginRight: 8, overflow: 'hidden' },
  photoRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 999,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoAdd: {
    width: 72,
    height: 72,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoAddText: { fontSize: 9, color: TRADE_DESK.muted, marginTop: 4 },
  noteInput: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 72,
    color: TRADE_DESK.text,
  },
  balanceLine: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.text, marginBottom: 6 },
  summaryBox: {
    marginTop: spacing.md,
    backgroundColor: '#e0f2fe',
    borderRadius: 12,
    padding: 12,
  },
  summaryGood: { color: '#15803d', fontWeight: '800' },
  summaryBad: { color: '#dc2626', fontWeight: '700', marginTop: 4 },
  saveBtn: {
    marginTop: spacing.lg,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 12,
    paddingVertical: 14,
  },
  saveBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
