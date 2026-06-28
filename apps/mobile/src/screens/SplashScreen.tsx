import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { platformApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';

export function SplashScreen() {
  const [status, setStatus] = useState('Connecting to Gumasta API...');

  useEffect(() => {
    (async () => {
      try {
        const res = await platformApi.healthLive();
        const health = unwrapData<{ status: string }>(res.data);
        if (health.status === 'ok') {
          setStatus('API ready');
        } else {
          setStatus('API degraded');
        }
      } catch {
        setStatus('Cannot reach API — check backend & URL');
      }
    })();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>Gumasta</Text>
      <ActivityIndicator size="large" color="#1a56db" style={styles.spinner} />
      <Text style={styles.status}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    padding: 24,
  },
  logo: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1a56db',
    marginBottom: 24,
  },
  spinner: { marginVertical: 16 },
  status: { fontSize: 14, color: '#64748b', textAlign: 'center' },
});
