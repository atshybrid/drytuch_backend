import React from 'react';
import { MaterialIcon, type MaterialIconName } from './material-icon';

export type MfgIconName =
  | 'home'
  | 'receipt'
  | 'cube'
  | 'wallet'
  | 'more'
  | 'add'
  | 'mic'
  | 'bell'
  | 'chevron-down'
  | 'chevron-right'
  | 'business'
  | 'trending'
  | 'trending-down'
  | 'cash'
  | 'document'
  | 'archive'
  | 'people'
  | 'person'
  | 'alert'
  | 'info'
  | 'check'
  | 'card'
  | 'printer'
  | 'chart'
  | 'calendar'
  | 'logout'
  | 'sale'
  | 'inventory'
  | 'bank'
  | 'clock'
  | 'activity'
  | 'shield'
  | 'search'
  | 'scan'
  | 'minus'
  | 'filter'
  | 'tag'
  | 'percent'
  | 'truck'
  | 'inbox'
  | 'warning'
  | 'map'
  | 'star'
  | 'star-outline';

const MAP: Record<MfgIconName, MaterialIconName> = {
  home: 'home-outline',
  receipt: 'receipt',
  cube: 'package-variant',
  wallet: 'wallet-outline',
  more: 'dots-horizontal',
  add: 'plus',
  mic: 'microphone',
  bell: 'bell-outline',
  'chevron-down': 'chevron-down',
  'chevron-right': 'chevron-right',
  business: 'office-building-outline',
  trending: 'trending-up',
  'trending-down': 'trending-down',
  cash: 'cash',
  document: 'file-document-outline',
  archive: 'archive-arrow-down-outline',
  people: 'account-group-outline',
  person: 'account-outline',
  alert: 'alert-circle-outline',
  info: 'information-outline',
  check: 'check-circle-outline',
  card: 'credit-card-outline',
  printer: 'printer-outline',
  chart: 'chart-bar',
  calendar: 'calendar-outline',
  logout: 'logout',
  sale: 'point-of-sale',
  inventory: 'warehouse',
  bank: 'bank-outline',
  clock: 'clock-outline',
  activity: 'history',
  shield: 'shield-check-outline',
  search: 'magnify',
  scan: 'barcode-scan',
  minus: 'minus',
  filter: 'filter-variant',
  tag: 'tag-outline',
  percent: 'percent-outline',
  truck: 'truck-delivery-outline',
  inbox: 'package-variant-closed',
  warning: 'alert-outline',
  map: 'map-marker-outline',
  star: 'star',
  'star-outline': 'star-outline',
};

export function MfgIcon({
  name,
  size = 22,
  color = '#065f46',
}: {
  name: MfgIconName;
  size?: number;
  color?: string;
}) {
  return <MaterialIcon name={MAP[name]} size={size} color={color} />;
}
