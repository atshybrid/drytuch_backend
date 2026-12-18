import React from 'react';
import { MaterialIcon, type MaterialIconName } from '../../components/material-icon';

type Props = { name: MaterialIconName; size?: number; color?: string };

export function GumastaIcon({ name, size = 22, color = '#fff' }: Props) {
  return <MaterialIcon name={name} size={size} color={color} />;
}
