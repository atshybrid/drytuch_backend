import React from 'react';
import { Alert, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { Card, PrimaryButton, Screen, SectionTitle } from '../../components/ui';
import { List } from 'react-native-paper';
import { useTheme } from '../../theme/ThemeContext';
import { API_BASE_URL } from '../../config';
import type { CafeStackParamList } from '../../navigation/types';

export function ProfileScreen() {
  const { user, logout, appMode } = useAuth();
  const t = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();

  const onLogout = () => {
    Alert.alert('Log out', 'End session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <Screen scroll>
      <Text style={{ fontSize: 26, fontWeight: '800', color: t.text }}>Account</Text>
      <Text style={{ color: t.muted, marginBottom: 16 }}>{appMode.toUpperCase()} app</Text>
      <Card>
        <SectionTitle>Profile</SectionTitle>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '600' }}>{user?.fullName}</Text>
        <Text style={{ color: t.muted, marginTop: 4 }}>{user?.email}</Text>
        {user?.tenant ? (
          <Text style={{ color: t.muted, marginTop: 8 }}>{user.tenant.businessName}</Text>
        ) : null}
        {user?.industry ? (
          <Text style={{ color: t.primary, marginTop: 4, fontWeight: '600' }}>
            {user.industry.name} ({user.industry.code})
          </Text>
        ) : null}
      </Card>
      {appMode === 'cafe' ? (
        <Card>
          <SectionTitle>Printer</SectionTitle>
          <Text style={{ color: t.muted, fontSize: 13, marginBottom: 8 }}>
            Customer bill prints first, then kitchen KOT.
          </Text>
          <List.Item
            title="Bluetooth thermal"
            description="MAC address · bill then KOT"
            left={(props) => <List.Icon {...props} icon="printer" />}
            right={(props) => <List.Icon {...props} icon="chevron-right" />}
            onPress={() => {
              const parent = navigation.getParent();
              if (parent?.navigate) {
                parent.navigate('PrinterSettings');
              } else {
                navigation.navigate('PrinterSettings');
              }
            }}
          />
        </Card>
      ) : null}
      <Card>
        <Text style={{ color: t.muted, fontSize: 12 }}>API</Text>
        <Text style={{ color: t.text, fontSize: 13, marginTop: 4 }}>{API_BASE_URL}</Text>
      </Card>
      <PrimaryButton label="Log out" onPress={onLogout} variant="ghost" />
    </Screen>
  );
}
