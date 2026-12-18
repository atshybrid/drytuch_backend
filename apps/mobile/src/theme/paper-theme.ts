import {
  MD3DarkTheme,
  MD3LightTheme,
  configureFonts,
  type MD3Theme,
} from 'react-native-paper';
import type { AppTheme } from './index';

const fontConfig = configureFonts({
  config: {
    fontFamily: 'Inter_400Regular',
    fontWeight: '400',
  },
  isV3: true,
});

/** Map Gumasta app tokens → React Native Paper MD3 */
export function paperThemeFromApp(app: AppTheme, dark = false): MD3Theme {
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  const isCafe = app.primary === '#D35400' || app.primary === '#B45309';
  const isMfg =
    app.primary === '#2F6B47' || app.primary === '#2D5A3D' || app.primary === '#8B5E3C';
  return {
    ...base,
    fonts: fontConfig,
    roundness: isMfg ? 8 : isCafe ? 12 : 12,
    colors: {
      ...base.colors,
      primary: app.primary,
      onPrimary: '#ffffff',
      primaryContainer: isCafe ? '#FFEDD5' : isMfg ? '#F0F7F4' : `${app.primary}22`,
      onPrimaryContainer: app.primaryDark,
      secondary: app.accent,
      onSecondary: '#ffffff',
      secondaryContainer: isCafe ? '#F4F4F5' : isMfg ? '#F4FAF7' : `${app.accent}33`,
      onSecondaryContainer: app.primaryDark,
      background: isCafe ? '#F8F9FA' : isMfg ? '#FFFFFF' : '#ffffff',
      onBackground: app.text,
      surface: '#ffffff',
      onSurface: app.text,
      surfaceVariant: isCafe ? '#f4f4f5' : isMfg ? '#F4FAF7' : app.bg,
      onSurfaceVariant: app.muted,
      outline: isCafe ? '#E7E5E4' : isMfg ? '#E8EEF0' : app.border,
      outlineVariant: isCafe ? '#F5F5F4' : isMfg ? '#F0F7F4' : app.border,
      elevation: {
        ...base.colors.elevation,
        level1: '#ffffff',
        level2: '#ffffff',
      },
      error: '#dc2626',
    },
  };
}
