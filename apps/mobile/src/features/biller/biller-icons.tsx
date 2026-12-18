import React from 'react';
import { MaterialIcon, type MaterialIconName } from '../../components/material-icon';

type IconProps = { size?: number; color?: string };

function Ico({ name, size = 22, color = '#0E1D15' }: IconProps & { name: MaterialIconName }) {
  return <MaterialIcon name={name} size={size} color={color} />;
}

export const Store = (p: IconProps) => <Ico name="store-outline" {...p} />;
export const ScanFace = (p: IconProps) => <Ico name="face-man-outline" {...p} />;
export const ChevronRight = (p: IconProps) => <Ico name="chevron-right" {...p} />;
export const Plus = (p: IconProps) => <Ico name="plus" {...p} />;
export const LogIn = (p: IconProps) => <Ico name="login" {...p} />;
export const LogOut = (p: IconProps) => <Ico name="logout" {...p} />;
export const IndianRupee = (p: IconProps) => <Ico name="currency-inr" {...p} />;
export const Printer = (p: IconProps) => <Ico name="printer-outline" {...p} />;
export const Share2 = (p: IconProps) => <Ico name="share-variant" {...p} />;
export const Split = (p: IconProps) => <Ico name="call-split" {...p} />;
export const BarChart3 = (p: IconProps) => <Ico name="chart-line" {...p} />;
export const Boxes = (p: IconProps) => <Ico name="package-variant" {...p} />;
export const CalendarCheck = (p: IconProps) => <Ico name="calendar-check" {...p} />;
export const Calculator = (p: IconProps) => <Ico name="calculator-variant" {...p} />;
export const Users = (p: IconProps) => <Ico name="account-group-outline" {...p} />;
export const Wallet = (p: IconProps) => <Ico name="wallet-outline" {...p} />;
export const Bell = (p: IconProps) => <Ico name="bell-outline" {...p} />;
export const Banknote = (p: IconProps) => <Ico name="cash" {...p} />;
export const Receipt = (p: IconProps) => <Ico name="receipt" {...p} />;
export const Lock = (p: IconProps) => <Ico name="lock-outline" {...p} />;
export const Check = (p: IconProps) => <Ico name="check" {...p} />;
