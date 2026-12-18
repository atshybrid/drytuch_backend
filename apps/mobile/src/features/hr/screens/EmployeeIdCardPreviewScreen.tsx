import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcon } from '../../../components/material-icon';
import { LoadingState } from '../../../components/ui';
import type { BranchStackParamList } from '../../../navigation/types';
import { TRADE_DESK } from '../../../theme/mfg-tokens';
import {
  downloadEmployeeIdCardJpg,
  shareEmployeeIdCardJpg,
  shareEmployeeIdCardPdf,
} from '../../../lib/employee-id-card';
import { toast } from '../ui';

type Side = 'front' | 'back';

export function EmployeeIdCardPreviewScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'EmployeeIdCardPreview'>>();
  const { employeeId, employeeName, retailBranchId } = route.params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState<Side>('front');
  const [uris, setUris] = useState<{ front?: string; back?: string }>({});
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [front, back] = await Promise.all([
        downloadEmployeeIdCardJpg(employeeId, 'front', retailBranchId),
        downloadEmployeeIdCardJpg(employeeId, 'back', retailBranchId),
      ]);
      setUris({ front, back });
    } catch (e) {
      setUris({});
      setError(e instanceof Error ? e.message : 'Could not load ID card preview');
    } finally {
      setLoading(false);
    }
  }, [employeeId, retailBranchId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const title = employeeName ? `ID card · ${employeeName}` : 'Employee ID card';
  const activeUri = side === 'front' ? uris.front : uris.back;

  const runShare = async (fn: () => Promise<void>) => {
    if (sharing) return;
    setSharing(true);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Share failed');
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
          <MaterialIcon name="chevron-left" size={24} color={TRADE_DESK.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.headerSub}>Latest photo & HR data · CR80</Text>
        </View>
      </View>

      <View style={styles.segRow}>
        {(['front', 'back'] as const).map((s) => {
          const on = side === s;
          return (
            <Pressable
              key={s}
              onPress={() => setSide(s)}
              style={[styles.segBtn, on && styles.segBtnOn]}
            >
              <Text style={[styles.segLabel, on && styles.segLabelOn]}>
                {s === 'front' ? 'Front' : 'Back'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        {loading ? (
          <LoadingState message="Rendering ID card…" />
        ) : error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void load()} style={styles.retryBtn}>
              <Text style={styles.retryLabel}>Try again</Text>
            </Pressable>
          </View>
        ) : activeUri ? (
          <Image source={{ uri: activeUri }} style={styles.cardImage} resizeMode="contain" />
        ) : (
          <Text style={styles.errorText}>Preview not available</Text>
        )}
      </ScrollView>

      {!loading && !error ? (
        <View style={styles.footer}>
          <Pressable
            disabled={sharing}
            onPress={() => void runShare(() => shareEmployeeIdCardPdf(employeeId, retailBranchId))}
            style={({ pressed }) => [styles.footerBtn, styles.footerPrimary, pressed && styles.pressed]}
          >
            {sharing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialIcon name="file-document-outline" size={18} color="#fff" />
                <Text style={styles.footerPrimaryLabel}>Share PDF</Text>
              </>
            )}
          </Pressable>
          <Pressable
            disabled={sharing}
            onPress={() => void runShare(() => shareEmployeeIdCardJpg(employeeId, side, retailBranchId))}
            style={({ pressed }) => [styles.footerBtn, styles.footerSecondary, pressed && styles.pressed]}
          >
            <MaterialIcon name="image-outline" size={18} color={TRADE_DESK.primary} />
            <Text style={styles.footerSecondaryLabel}>Share {side}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: TRADE_DESK.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  backBtn: { padding: 8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  headerSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  segRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 4,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segBtnOn: { backgroundColor: TRADE_DESK.heroBg },
  segLabel: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.muted },
  segLabelOn: { color: TRADE_DESK.primary },
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 16, justifyContent: 'center' },
  cardImage: {
    width: '100%',
    aspectRatio: 54 / 86,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  errorBox: { alignItems: 'center', gap: 12, paddingVertical: 32 },
  errorText: { textAlign: 'center', color: TRADE_DESK.muted, fontSize: 14, lineHeight: 20 },
  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.primary,
  },
  retryLabel: { color: '#fff', fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  footerPrimary: { backgroundColor: TRADE_DESK.primary },
  footerSecondary: {
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  footerPrimaryLabel: { color: '#fff', fontWeight: '800', fontSize: 15 },
  footerSecondaryLabel: { color: TRADE_DESK.primary, fontWeight: '800', fontSize: 15 },
  pressed: { opacity: 0.88 },
});
