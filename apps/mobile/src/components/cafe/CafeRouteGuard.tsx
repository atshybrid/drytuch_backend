import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { canAccess, canAccessRoute, type CafeCapability } from '../../lib/cafe-role-access';
import type { CafeStackParamList } from '../../navigation/types';

export function CafeRouteGuard({
  route,
  children,
}: {
  route: keyof CafeStackParamList;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const theme = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const allowed = canAccessRoute(user, route);

  useEffect(() => {
    if (!allowed && navigation.canGoBack()) {
      // Prevent lingering on unauthorized deep links
    }
  }, [allowed, navigation]);

  if (allowed) return <>{children}</>;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        padding: 24,
        justifyContent: 'center',
      }}
    >
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
        Access denied
      </Text>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 20 }}>
        Your role does not include this screen. Contact the business owner if you need access.
      </Text>
      <Button mode="contained" onPress={() => navigation.navigate('CafeTabs')}>
        Go to home
      </Button>
    </View>
  );
}

export function withCafeRouteGuard<P extends object>(
  route: keyof CafeStackParamList,
  Screen: React.ComponentType<P>,
) {
  return function GuardedScreen(props: P) {
    return (
      <CafeRouteGuard route={route}>
        <Screen {...props} />
      </CafeRouteGuard>
    );
  };
}

/** Tab screens are not stack routes — gate by capability before any data fetch. */
export function CafeCapabilityGuard({
  capability,
  children,
}: {
  capability: CafeCapability;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const theme = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const allowed = canAccess(user, capability);

  if (allowed) return <>{children}</>;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        padding: 24,
        justifyContent: 'center',
      }}
    >
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
        Access denied
      </Text>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 20 }}>
        Your role does not include this screen. Contact the business owner if you need access.
      </Text>
      <Button mode="contained" onPress={() => navigation.navigate('CafeTabs')}>
        Go to home
      </Button>
    </View>
  );
}
