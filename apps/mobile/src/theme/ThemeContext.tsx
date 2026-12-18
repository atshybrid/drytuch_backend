import React, { createContext, useContext } from 'react';
import type { AppTheme } from '../theme';
import { colors } from '../theme';

const ThemeCtx = createContext<AppTheme>(colors.erp);

export function ThemeProvider({
  theme,
  children,
}: {
  theme: AppTheme;
  children: React.ReactNode;
}) {
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  return useContext(ThemeCtx);
}
