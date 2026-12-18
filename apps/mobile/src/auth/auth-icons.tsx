import React from 'react';
import { MaterialIcon, type MaterialIconName } from '../components/material-icon';
import { authTheme } from './auth-theme';

export function FingerprintIcon({ size = 24, color = authTheme.primary }: { size?: number; color?: string }) {
  return <MaterialIcon name="fingerprint" size={size} color={color} />;
}

export function FaceIdIcon({ size = 24, color = authTheme.primary }: { size?: number; color?: string }) {
  return <MaterialIcon name="face-recognition" size={size} color={color} />;
}

export function BackIcon({ color = authTheme.navy, size = 24 }: { color?: string; size?: number }) {
  return <MaterialIcon name="arrow-left" size={size} color={color} />;
}

export function DeleteIcon({ size = 22, color = authTheme.navy }: { size?: number; color?: string }) {
  return <MaterialIcon name="backspace-outline" size={size} color={color} />;
}

export function ShieldIcon({ size = 18, color = authTheme.muted }: { size?: number; color?: string }) {
  return <MaterialIcon name="shield-check-outline" size={size} color={color} />;
}

export function AuthIcon({
  name,
  size = 22,
  color = authTheme.primary,
}: {
  name: MaterialIconName;
  size?: number;
  color?: string;
}) {
  return <MaterialIcon name={name} size={size} color={color} />;
}
