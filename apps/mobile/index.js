import { installDevConsoleFilters } from './src/lib/dev-console-filters';

installDevConsoleFilters();

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const notifee = require('@notifee/react-native').default;
  notifee.onBackgroundEvent(async () => {
    /* tap handled when app opens via getInitialNotification */
  });
} catch {
  /* Notifee native module — run pnpm android:run after adding the package */
}

import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
