import React from 'react';
import { MaterialIcon } from '../../components/material-icon';

type P = { size?: number; color?: string };

export function IconX(p: P) {
  return <MaterialIcon name="close" size={p.size ?? 20} color={p.color ?? '#EAF2EC'} />;
}
export function IconCheck(p: P) {
  return <MaterialIcon name="check" size={p.size ?? 52} color={p.color ?? '#fff'} />;
}
export function IconMapPin(p: P) {
  return <MaterialIcon name="map-marker-outline" size={p.size ?? 13} color={p.color ?? '#5EDB8F'} />;
}
