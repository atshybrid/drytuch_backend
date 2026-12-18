import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import {
  MFG_NOTIFY_TEST_COUNT,
  runMfgDeskNotificationTestSuite,
  type MfgNotifyTestResult,
} from '../../lib/mfg-desk-notification-test';

/** __DEV__ only — fires all manufacturing local notification templates. */
export function MfgDeskNotificationTestScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { branch } = useBranch();
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<MfgNotifyTestResult[] | null>(null);

  const expoGo = Constants.appOwnership === 'expo';

  const run = useCallback(async () => {
    if (!user?.id || expoGo) return;
    setBusy(true);
    setResults(null);
    try {
      const out = await runMfgDeskNotificationTestSuite(user.id, branch?.name);
      setResults(out);
    } finally {
      setBusy(false);
    }
  }, [branch?.name, expoGo, user?.id]);

  const passed = results?.filter((r) => r.ok).length ?? 0;
  const failed = results?.filter((r) => !r.ok).length ?? 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backGlyph}>←</Text>
        </Pressable>
        <Text style={styles.title}>Desk notifications test</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {expoGo ? (
          <Text style={styles.warn}>
            Local notifications do not run in Expo Go. Use a debug build (`pnpm android:run`).
          </Text>
        ) : (
          <Text style={styles.hint}>
            Sends {MFG_NOTIFY_TEST_COUNT} rich alerts with banner images (~
            {Math.round((MFG_NOTIFY_TEST_COUNT * 650) / 1000)}s). After adding Notifee, run{' '}
            <Text style={{ fontWeight: '800' }}>pnpm android:run</Text> once. Allow notifications, expand a
            card in the shade to see the image.
          </Text>
        )}

        <Pressable
          disabled={busy || expoGo || !user?.id}
          onPress={() => void run()}
          style={({ pressed }) => [styles.primaryBtn, (busy || expoGo) && styles.primaryDisabled, pressed && { opacity: 0.92 }]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>Run all notification tests</Text>
          )}
        </Pressable>

        {results ? (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              Done — {passed} ok{failed ? `, ${failed} failed` : ''}
            </Text>
            {results.map((r) => (
              <View key={r.id} style={styles.row}>
                <Text style={r.ok ? styles.rowOk : styles.rowBad}>{r.ok ? '✓' : '✗'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{r.label}</Text>
                  {r.error ? <Text style={styles.rowErr}>{r.error}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F1E8' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E6DFCF',
    backgroundColor: '#fff',
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F1E8',
  },
  backGlyph: { fontSize: 20, fontWeight: '600', color: '#0E1D15' },
  title: { fontSize: 17, fontWeight: '800', color: '#0E1D15', flex: 1 },
  body: { padding: 16, gap: 14 },
  hint: { fontSize: 14, color: '#66786C', lineHeight: 20 },
  warn: { fontSize: 14, color: '#C23B2E', lineHeight: 20, fontWeight: '600' },
  primaryBtn: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: '#1E3D2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: { opacity: 0.5 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  summary: { gap: 8, marginTop: 8 },
  summaryText: { fontWeight: '800', color: '#0E1D15', fontSize: 15 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  rowOk: { color: '#2F6B47', fontWeight: '800', width: 18 },
  rowBad: { color: '#C23B2E', fontWeight: '800', width: 18 },
  rowLabel: { fontSize: 14, color: '#0E1D15', fontWeight: '600' },
  rowErr: { fontSize: 12, color: '#C23B2E', marginTop: 2 },
});
