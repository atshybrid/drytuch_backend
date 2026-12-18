import React from 'react';
import { MaterialIcon, type MaterialIconName } from '../../components/material-icon';
import type { OpsTask } from './types';

const MAP: Record<OpsTask['icon'], MaterialIconName> = {
  spray: 'spray',
  tv: 'television',
  generator: 'lightning-bolt',
  bike: 'bicycle',
  sim: 'sim',
  other: 'file-document-outline',
};

export function OpsTaskIcon({
  icon,
  size,
  color,
}: {
  icon: OpsTask['icon'];
  size: number;
  color: string;
}) {
  return <MaterialIcon name={MAP[icon]} size={size} color={color} />;
}
