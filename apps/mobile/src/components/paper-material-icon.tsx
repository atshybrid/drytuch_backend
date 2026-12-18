import React from 'react';
import { MaterialIcon, type MaterialIconName } from './material-icon';

/** react-native-paper `settings.icon` — safe on Hermes (no @expo/vector-icons class Icon). */
export function PaperMaterialIcon({
  name,
  color,
  size,
  direction,
}: {
  name: string;
  color?: string;
  size: number;
  direction?: 'rtl' | 'ltr' | 'auto';
}) {
  return (
    <MaterialIcon
      name={name as MaterialIconName}
      size={size}
      color={color ?? '#0f172a'}
      style={direction === 'rtl' ? { transform: [{ scaleX: -1 }] } : undefined}
    />
  );
}
