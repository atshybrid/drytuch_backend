import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { API_BASE_URL } from '../config';

type Props = { children: React.ReactNode };

export class AppErrorBoundary extends React.Component<
  Props,
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (__DEV__) {
      console.error('[Gumasta] AppErrorBoundary', error);
    }
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.root}>
          <Text style={styles.title}>App error</Text>
          <Text style={styles.hint}>Close and reopen the app. If it continues, reinstall the latest APK.</Text>
          <ScrollView style={styles.scroll}>
            <Text style={styles.mono}>{this.state.error.message}</Text>
            {!__DEV__ ? (
              <Text style={styles.api}>API: {API_BASE_URL}</Text>
            ) : null}
          </ScrollView>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 24,
    paddingTop: 48,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  hint: { fontSize: 14, color: '#475569', lineHeight: 20, marginBottom: 16 },
  scroll: { flex: 1 },
  mono: { fontSize: 12, color: '#991b1b', fontFamily: 'monospace' },
  api: { marginTop: 16, fontSize: 11, color: '#64748b' },
});
