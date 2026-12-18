import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { AuthProvider } from './src/lib/auth-context';
import { LanguageProvider } from './src/lib/language-context';
import { PrinterProvider } from './src/lib/printer-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import { TtsBootstrap } from './src/components/TtsBootstrap';
import { setupCafeNotifications } from './src/lib/cafe-notifications';
import { VideoSplash } from './src/components/VideoSplash';
import { preloadMaterialCommunityFont } from './src/components/material-icon';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';

setupCafeNotifications();

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const [mciFontReady, setMciFontReady] = React.useState(false);
  React.useEffect(() => {
    void preloadMaterialCommunityFont().then(() => setMciFontReady(true));
  }, []);

  if (!fontsLoaded || !mciFontReady) {
    return <VideoSplash showSpinnerAfter={false} />;
  }

  return (
    <AppErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AuthProvider>
            <LanguageProvider>
              <PrinterProvider>
                <TtsBootstrap />
                <StatusBar style="dark" />
                <AppNavigator />
              </PrinterProvider>
            </LanguageProvider>
          </AuthProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </AppErrorBoundary>
  );
}
