import React from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../lib/auth-context';
import { SessionSync } from '../components/SessionSync';
import { SplashScreen } from '../screens/SplashScreen';
import { AuthNavigator } from '../auth/AuthNavigator';
import { MainNavigator } from './MainNavigator';
import { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: '#F8FAFC' },
};

export function AppNavigator() {
  const { isLoading, pendingBiometricUnlock, isAuthenticated } = useAuth();

  return (
    <NavigationContainer theme={navTheme}>
      {isAuthenticated ? <SessionSync /> : null}
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isLoading || pendingBiometricUnlock ? (
          <Stack.Screen name="Splash" component={SplashScreen} />
        ) : !isAuthenticated ? (
          <Stack.Screen name="Login" component={AuthNavigator} />
        ) : (
          <Stack.Screen name="Main" component={MainNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
