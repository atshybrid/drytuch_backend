import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../../../components/mfg-icons';
import type { BranchStackParamList } from '../../../navigation/types';
import { B } from '../theme';
import { toast } from '../ui';
import {
  fetchEmployeeLetterPreview,
  openLocalPdfUri,
  resolveEmployeeLetterPdfUri,
  shareEmployeeLetterPdf,
  type EmployeeLetterPreviewMeta,
} from '../../../lib/employee-hrm-letter';
import {
  letterMissingPrimarySheet,
  navigateEmployeeLetterEdit,
} from '../lib/employee-letter-nav';

export function EmployeeLetterPreviewScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'EmployeeLetterPreview'>>();
  const { employeeId, employeeName, letterType, retailBranchId } = route.params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<EmployeeLetterPreviewMeta | null>(null);
  const [pdfUri, setPdfUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title = letterType === 'offer' ? 'Offer letter' : 'Appointment letter';
  const missing = meta?.missingFields ?? [];

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let letterMeta: EmployeeLetterPreviewMeta;
      try {
        letterMeta = await fetchEmployeeLetterPreview(employeeId, letterType, retailBranchId);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes('Cannot GET')) {
          throw new Error(
            'Letter API not loaded — restart backend: lsof -ti:3000 | xargs kill -9 && pnpm dev:api',
          );
        }
        if (msg.includes('Database schema') || msg.includes('enum is out of date')) {
          throw new Error(
            'Letter tables need a one-time DB update on this Mac: bash scripts/mfg-prod-migrate.sh --apply',
          );
        }
        throw e;
      }
      setMeta(letterMeta);
      const uri = await resolveEmployeeLetterPdfUri(
        employeeId,
        letterType,
        letterMeta.html!,
        retailBranchId,
      );
      setPdfUri(uri);
    } catch (e) {
      setPdfUri(null);
      setError(e instanceof Error ? e.message : 'Could not load letter');
    } finally {
      setLoading(false);
    }
  }, [employeeId, letterType, retailBranchId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const openPdf = async () => {
    if (!pdfUri) return;
    setBusy(true);
    try {
      await openLocalPdfUri(pdfUri);
    } catch {
      toast('Could not open PDF — use Share PDF');
    } finally {
      setBusy(false);
    }
  };

  const onShare = async () => {
    setBusy(true);
    try {
      await shareEmployeeLetterPdf(employeeId, letterType, retailBranchId, pdfUri ?? undefined);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Share failed');
    } finally {
      setBusy(false);
    }
  };

  const editEmployee = () => {
    const sheet = letterMissingPrimarySheet(missing);
    navigateEmployeeLetterEdit(navigation, employeeId, sheet);
  };

  const refNo = meta?.refNo ?? null;
  const status = meta?.status ?? null;

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Back">
          <Text style={styles.backGlyph}>←</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {employeeName ?? 'Employee'}
            {refNo ? ` · Ref ${refNo}` : ''}
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={B.green} />
          <Text style={styles.loadingText}>Generating letter PDF…</Text>
        </View>
      ) : error ? (
        <ScrollView contentContainerStyle={styles.center}>
          <Text style={styles.errorTitle}>Could not load letter</Text>
          <Text style={styles.errorBody}>{error}</Text>
          <Pressable onPress={editEmployee} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Edit employee profile</Text>
          </Pressable>
          <Pressable onPress={() => void load()} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.readyWrap}>
          {missing.length > 0 ? (
            <View style={styles.missingCard}>
              <Text style={styles.missingTitle}>Profile incomplete for letter</Text>
              <Text style={styles.missingBody}>
                PDF uses current employee data. Fix on employee profile, then return here — preview refreshes
                automatically.
              </Text>
              {missing.map((m) => (
                <Text key={m.code} style={styles.missingRow}>
                  · {m.label}
                </Text>
              ))}
              <Pressable onPress={editEmployee} style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.92 }]}>
                <MfgIcon name="document" size={18} color={B.greenDark} />
                <Text style={styles.editBtnText}>
                  {letterMissingPrimarySheet(missing) === 'pay' ? 'Edit pay on employee' : 'Edit employee profile'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.heroCard}>
            <View style={styles.heroIcon}>
              <MfgIcon name="document" size={28} color={B.greenDark} />
            </View>
            <Text style={styles.heroTitle}>PDF ready</Text>
            <Text style={styles.heroBody}>
              Generated from employee profile, pay, and branch — same as web HR letters.
            </Text>
            {status ? (
              <View style={styles.statusPill}>
                <Text style={styles.statusText}>{status === 'ISSUED' ? 'Issued' : 'Draft'}</Text>
              </View>
            ) : null}
          </View>

          <Pressable
            disabled={busy || !pdfUri}
            onPress={() => void openPdf()}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92 }]}
          >
            <MfgIcon name="document" size={20} color={B.onGreen} />
            <Text style={styles.primaryBtnText}>Open letter</Text>
          </Pressable>

          <Pressable
            disabled={busy}
            onPress={() => void onShare()}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.92 }]}
          >
            <MfgIcon name="printer" size={20} color={B.greenDark} />
            <Text style={styles.secondaryBtnText}>Share PDF</Text>
          </Pressable>

          <Text style={styles.footNote}>
            If Open does nothing on your phone, tap Share PDF and choose Drive or a PDF viewer.
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: B.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: B.line,
    backgroundColor: B.surface,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: B.bg,
  },
  backGlyph: { fontSize: 20, color: B.ink, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800', color: B.ink },
  sub: { fontSize: 12, color: B.muted, marginTop: 2 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  loadingText: { color: B.muted, fontWeight: '600' },
  errorTitle: { fontSize: 18, fontWeight: '800', color: B.ink },
  errorBody: { color: B.muted, textAlign: 'center', lineHeight: 20 },
  readyWrap: { padding: 16, gap: 12 },
  missingCard: {
    backgroundColor: B.amberSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
    gap: 6,
  },
  missingTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  missingBody: { fontSize: 13, color: B.muted, lineHeight: 19 },
  missingRow: { fontSize: 13, color: B.ink, fontWeight: '600' },
  editBtn: {
    marginTop: 6,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: B.surface,
    borderWidth: 1,
    borderColor: B.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  editBtnText: { color: B.greenDark, fontWeight: '800', fontSize: 14 },
  heroCard: {
    backgroundColor: B.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: B.line,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 20, fontWeight: '800', color: B.ink },
  heroBody: { fontSize: 13, color: B.muted, textAlign: 'center', lineHeight: 19 },
  statusPill: {
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: B.amberSoft,
  },
  statusText: { fontSize: 12, fontWeight: '800', color: B.amber },
  primaryBtn: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: B.greenDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: B.onGreen, fontWeight: '800', fontSize: 16 },
  secondaryBtn: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: B.surface,
    borderWidth: 1,
    borderColor: B.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryBtnText: { color: B.greenDark, fontWeight: '800', fontSize: 16 },
  footNote: { fontSize: 12, color: B.muted, textAlign: 'center', lineHeight: 17, paddingHorizontal: 8 },
});
