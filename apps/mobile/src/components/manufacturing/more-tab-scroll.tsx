import React from 'react';
import type { RefreshControlProps } from 'react-native';
import { useExpandDockOnFocus } from '../../features/manager-pulse/hive-dock';
import { PulseDeskScroll } from '../../features/manager-pulse/pulse-desk-scroll';

/** Manager / biller “More” tab — dock-aware scroll + hide dock on scroll down. */
export function MoreTabScroll({
  children,
  refreshControl,
}: {
  children: React.ReactNode;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}) {
  useExpandDockOnFocus();
  return <PulseDeskScroll refreshControl={refreshControl}>{children}</PulseDeskScroll>;
}
