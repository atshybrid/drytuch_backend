import React from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from '@expo-google-fonts/figtree';
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';
import { StoreAdminProvider, useApp } from './store/AppStore';
import { StoreDeskNavigator } from './navigation/StoreDeskNavigator';
import { ToastHost } from './components/ui';
import { AppLock } from './screens/MpinScreen';
import { useAuth } from '../../lib/auth-context';

function Shell() {
  const { c, dark } = useTheme();
  const { toast } = useApp();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <StoreDeskNavigator />
      <AppLock />
      <ToastHost toast={toast} />
    </View>
  );
}

function StoreDeskInner() {
  const themeKey =
    (useAuth().user?.tenant?.businessName?.toLowerCase().includes('hex') && 'hexbee') ||
    (useAuth().user?.tenant?.businessName?.toLowerCase().includes('amr') && 'farm-mill') ||
    'home-decor';

  return (
    <ThemeProvider initialStore={themeKey as 'home-decor' | 'farm-mill' | 'hexbee'}>
      <StoreAdminProvider>
        <Shell />
      </StoreAdminProvider>
    </ThemeProvider>
  );
}

export function StoreDeskRoot() {
  const [loaded] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    JetBrainsMono_600SemiBold,
  });
  if (!loaded) return null;
  return <StoreDeskInner />;
}
