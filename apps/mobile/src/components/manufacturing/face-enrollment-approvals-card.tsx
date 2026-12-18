import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { MfgIcon } from '../mfg-icons';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { resolvePublicUrl } from '../../lib/media-url';
import type { PendingFaceEnrollment } from '../../hooks/use-pending-face-enrollments';
import { spacing } from '../../theme/design-tokens';

export function FaceEnrollmentApprovalsCard({
  rows,
  loading,
  onRefresh,
  onReview,
  onReEnroll,
}: {
  rows: PendingFaceEnrollment[];
  loading: boolean;
  onRefresh: () => void;
  onReview: (id: string, decision: 'APPROVED' | 'REJECTED') => Promise<void>;
  /** Manager captures a new face for staff (optional). */
  onReEnroll?: (row: PendingFaceEnrollment) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!loading && rows.length === 0) return null;

  const confirm = (id: string, decision: 'APPROVED' | 'REJECTED', name: string) => {
    const title = decision === 'APPROVED' ? 'Approve face?' : 'Reject photo?';
    const msg =
      decision === 'APPROVED'
        ? `${name} can use face check-in after you approve.`
        : `${name} must enroll their face again.`;
    Alert.alert(title, msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: decision === 'APPROVED' ? 'Approve' : 'Reject',
        style: decision === 'REJECTED' ? 'destructive' : 'default',
        onPress: () => {
          setBusyId(id);
          void onReview(id, decision).finally(() => setBusyId(null));
        },
      },
    ]);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <MfgIcon name="person" size={20} color="#E65100" />
          <Text style={styles.title}>HR · Face approval</Text>
          {rows.length > 0 ? (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{rows.length}</Text>
            </View>
          ) : null}
        </View>
        <Pressable onPress={onRefresh} hitSlop={8} disabled={loading}>
          <Text style={styles.refresh}>{loading ? 'Updating…' : 'Refresh'}</Text>
        </Pressable>
      </View>
      <Text style={styles.sub}>Review staff photos from mobile enroll — approve to enable attendance.</Text>

      {loading && rows.length === 0 ? (
        <ActivityIndicator style={{ marginVertical: spacing.md }} color={TRADE_DESK.primary} />
      ) : null}

      {rows.map((row) => {
        const busy = busyId === row.id;
        return (
          <View key={row.id} style={styles.item}>
            <View style={styles.identity}>
              {row.photoUrl ? (
                <Image source={{ uri: resolvePublicUrl(row.photoUrl) }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.thumbPlaceholder]}>
                  <MfgIcon name="person" size={28} color={TRADE_DESK.muted} />
                </View>
              )}
              <View style={styles.identityText}>
                <Text style={styles.name} numberOfLines={1}>{row.employeeName}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[row.employeeCode, row.mobile].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>

            <View style={styles.actionRow}>
              <Pressable
                style={[styles.rejectBtn, busy && styles.btnDisabled]}
                disabled={busy}
                onPress={() => confirm(row.id, 'REJECTED', row.employeeName)}
                accessibilityRole="button"
                accessibilityLabel={`Reject face for ${row.employeeName}`}
              >
                <Text style={styles.rejectLabel}>Reject</Text>
              </Pressable>
              <Pressable
                style={[styles.approveBtn, busy && styles.btnDisabled]}
                disabled={busy}
                onPress={() => confirm(row.id, 'APPROVED', row.employeeName)}
                accessibilityRole="button"
                accessibilityLabel={`Approve face for ${row.employeeName}`}
              >
                {busy ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <MfgIcon name="check" size={18} color="#fff" />
                    <Text style={styles.approveLabel}>Approve</Text>
                  </>
                )}
              </Pressable>
            </View>
            {onReEnroll && row.employeeId ? (
              <Pressable
                style={[styles.reEnrollBtn, busy && styles.btnDisabled]}
                disabled={busy}
                onPress={() => onReEnroll(row)}
                accessibilityRole="button"
                accessibilityLabel={`Re-enroll face for ${row.employeeName}`}
              >
                <MfgIcon name="scan" size={18} color={TRADE_DESK.primary} />
                <Text style={styles.reEnrollLabel}>Re-enroll (manager camera)</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: TRADE_DESK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  title: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  countBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E65100',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  countText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  refresh: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.primary },
  sub: { fontSize: 12, color: TRADE_DESK.muted, lineHeight: 17, marginBottom: spacing.md },
  item: {
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  thumb: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: '#fff' },
  thumbPlaceholder: {
    backgroundColor: TRADE_DESK.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  meta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  rejectBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.card,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  rejectLabel: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.muted },
  approveBtn: {
    flex: 1.35,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.forestDeep,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
  },
  approveLabel: { fontSize: 15, fontWeight: '800', color: '#fff' },
  reEnrollBtn: {
    marginTop: spacing.sm,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: TRADE_DESK.primary,
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: spacing.sm,
  },
  reEnrollLabel: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.primary },
  btnDisabled: { opacity: 0.55 },
});
