import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth, ApiError } from '../../lib/auth-context';
import { DEMO_ACCOUNTS } from '../../lib/industry';
import { GumastaBrand } from '../../components/gumasta-brand';
import { PrimaryButton } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';
import { API_BASE_URL } from '../../config';

export function LoginScreen() {
  const { loginMobile } = useAuth();
  const t = useTheme();
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      await loginMobile(mobile.trim(), mpin.trim());
    } catch (err) {
      const message =
        err instanceof ApiError ? err.errors?.join('\n') ?? err.message : 'Login failed';
      Alert.alert('Login failed', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.wrap}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <GumastaBrand logoSize={72} style={{ marginBottom: 8 }} />
          <Text style={styles.loginSub}>Sign in with mobile number & MPIN</Text>

          <View style={[styles.card, { borderColor: t.border }]}>
            <Text style={styles.label}>Mobile number</Text>
            <TextInput
              style={[styles.input, { borderColor: t.border, color: t.text }]}
              keyboardType="phone-pad"
              placeholder="10-digit mobile"
              placeholderTextColor="#94a3b8"
              value={mobile}
              onChangeText={setMobile}
            />
            <Text style={styles.label}>MPIN</Text>
            <TextInput
              style={[styles.input, { borderColor: t.border, color: t.text }]}
              secureTextEntry
              keyboardType="number-pad"
              placeholder="••••"
              placeholderTextColor="#94a3b8"
              value={mpin}
              onChangeText={setMpin}
              maxLength={6}
            />

            <PrimaryButton label="Sign in" onPress={submit} loading={loading} />

            <Text style={styles.demoLabel}>Quick demo accounts</Text>
            <View style={styles.chips}>
              {DEMO_ACCOUNTS.map((d) => (
                <Pressable
                  key={d.label}
                  onPress={() => {
                    setMobile(d.mobile);
                    setMpin(d.mpin);
                  }}
                  style={[styles.chip, { borderColor: t.border }]}
                >
                  <Text style={[styles.chipText, { color: t.primary }]}>{d.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Text style={styles.hint}>{API_BASE_URL}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 40 },
  loginSub: {
    fontSize: 15,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 24,
    fontWeight: '500',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  label: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 6, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
    marginBottom: 8,
    backgroundColor: '#f8fafc',
  },
  demoLabel: { fontSize: 11, fontWeight: '600', color: '#94a3b8', marginTop: 16, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11, textAlign: 'center', marginTop: 20, color: '#94a3b8' },
});
