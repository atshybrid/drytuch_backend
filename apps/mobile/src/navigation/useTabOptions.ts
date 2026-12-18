import { useTheme } from '../theme/ThemeContext';

export function useTabOptions() {
  const t = useTheme();
  return {
    headerStyle: { backgroundColor: t.card },
    headerTintColor: t.text,
    headerShadowVisible: false,
    tabBarStyle: {
      backgroundColor: t.card,
      borderTopColor: t.border,
    },
    tabBarActiveTintColor: t.primary,
    tabBarInactiveTintColor: t.muted,
  };
}
