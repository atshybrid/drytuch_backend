import React from 'react';
import { MaterialIcon, type MaterialIconName } from '../../components/material-icon';

type IconProps = { size?: number; color?: string; strokeWidth?: number };

function Ico({ name, size = 22, color = '#0E1D15' }: IconProps & { name: MaterialIconName }) {
  return <MaterialIcon name={name} size={size} color={color} />;
}

export const ChevronLeft = (p: IconProps) => <Ico name="chevron-left" {...p} />;
export const Download = (p: IconProps) => <Ico name="download" {...p} />;
export const ArrowDownLeft = (p: IconProps) => <Ico name="arrow-bottom-left" {...p} />;
export const ArrowUpRight = (p: IconProps) => <Ico name="arrow-top-right" {...p} />;
export const ArrowLeftRight = (p: IconProps) => <Ico name="swap-horizontal" {...p} />;
