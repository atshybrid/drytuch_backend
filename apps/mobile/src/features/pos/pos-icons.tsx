import React from 'react';
import { MaterialIcon, type MaterialIconName } from '../../components/material-icon';

type IconProps = { size?: number; color?: string; strokeWidth?: number };

function Ico({ name, size = 22, color = '#0E1D15' }: IconProps & { name: MaterialIconName }) {
  return <MaterialIcon name={name} size={size} color={color} />;
}

export const X = (p: IconProps) => <Ico name="close" {...p} />;
export const ArrowRight = (p: IconProps) => <Ico name="arrow-right" {...p} />;
export const ChevronLeft = (p: IconProps) => <Ico name="chevron-left" {...p} />;
export const ChevronDown = (p: IconProps) => <Ico name="chevron-down" {...p} />;
export const Search = (p: IconProps) => <Ico name="magnify" {...p} />;
export const Scan = (p: IconProps) => <Ico name="barcode-scan" {...p} />;
export const User = (p: IconProps) => <Ico name="account-outline" {...p} />;
export const UserPlus = (p: IconProps) => <Ico name="account-plus-outline" {...p} />;
export const LayoutGrid = (p: IconProps) => <Ico name="view-grid-outline" {...p} />;
export const List = (p: IconProps) => <Ico name="format-list-bulleted" {...p} />;
export const ShoppingBasket = (p: IconProps) => <Ico name="cart-outline" {...p} />;
export const Minus = (p: IconProps) => <Ico name="minus" {...p} />;
export const Plus = (p: IconProps) => <Ico name="plus" {...p} />;
export const Check = (p: IconProps) => <Ico name="check" {...p} />;
export const Percent = (p: IconProps) => <Ico name="percent-outline" {...p} />;
export const Trash2 = (p: IconProps) => <Ico name="delete-outline" {...p} />;
export const Banknote = (p: IconProps) => <Ico name="cash" {...p} />;
export const Smartphone = (p: IconProps) => <Ico name="cellphone" {...p} />;
export const CreditCard = (p: IconProps) => <Ico name="credit-card-outline" {...p} />;
export const Split = (p: IconProps) => <Ico name="call-split" {...p} />;
export const Printer = (p: IconProps) => <Ico name="printer-outline" {...p} />;
export const PrinterIcon = Printer;
export const Share2 = (p: IconProps) => <Ico name="share-variant" {...p} />;
export const Undo2 = (p: IconProps) => <Ico name="undo" {...p} />;
export const RefreshCw = (p: IconProps) => <Ico name="refresh" {...p} />;
