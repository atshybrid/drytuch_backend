import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GumastaBrandLogo } from '../../components/gumasta-brand';
import { MaterialIcon } from '../../components/material-icon';
import { authTheme } from '../../auth/auth-theme';
import { useAppLanguage } from '../../lib/language-context';
import type { AppLanguage } from '../../lib/language-storage';

const OPTIONS: Array<{ id: AppLanguage; title: string; subtitle: string }> = [
  { id: 'te', title: 'తెలుగు', subtitle: 'Telugu' },
  { id: 'hi', title: 'हिंदी', subtitle: 'Hindi' },
  { id: 'en', title: 'English', subtitle: 'English' },
];

export function LanguagePickerScreen() {
  const insets = useSafeAreaInsets();
  const { saveLanguage } = useAppLanguage();
  const [selected, setSelected] = useState<AppLanguage>('te');
  const [saving, setSaving] = useState(false);

  const onContinue = async () => {
    setSaving(true);
    try {
      await saveLanguage(selected);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={[styles.accentBar, { height: insets.top + 3 }]} />
      <View style={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
        <GumastaBrandLogo width={180} />
        <Text style={styles.heading}>Choose language</Text>
        <Text style={styles.sub}>Used for voice billing and assistant replies</Text>

        <View style={styles.list}>
          {OPTIONS.map((opt) => {
            const on = selected === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setSelected(opt.id)}
                style={[styles.card, on && styles.cardOn]}
              >
                <View>
                  <Text style={[styles.cardTitle, on && styles.cardTitleOn]}>{opt.title}</Text>
                  <Text style={styles.cardSub}>{opt.subtitle}</Text>
                </View>
                {on ? (
                  <MaterialIcon name="check-circle" size={22} color={authTheme.primary} />
                ) : (
                  <MaterialIcon name="circle-outline" size={22} color={authTheme.border} />
                )}
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={() => void onContinue()} disabled={saving} style={[styles.cta, saving && styles.ctaDisabled]}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaText}>Continue</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: authTheme.canvas },
  accentBar: { backgroundColor: authTheme.primary },
  body: { flex: 1, paddingHorizontal: 20, alignItems: 'center', paddingTop: 24 },
  heading: { marginTop: 24, fontSize: 22, fontWeight: '700', color: authTheme.navy },
  sub: { marginTop: 6, fontSize: 14, color: authTheme.muted, textAlign: 'center' },
  list: { width: '100%', marginTop: 24, gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: authTheme.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: authTheme.border,
  },
  cardOn: { borderColor: authTheme.primary, backgroundColor: '#f8fbff' },
  cardTitle: { fontSize: 18, fontWeight: '600', color: authTheme.navy },
  cardTitleOn: { color: authTheme.primary },
  cardSub: { fontSize: 13, color: authTheme.muted, marginTop: 2 },
  cta: {
    marginTop: 'auto',
    width: '100%',
    minHeight: 52,
    borderRadius: authTheme.radius.md,
    backgroundColor: authTheme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaDisabled: { opacity: 0.7 },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
