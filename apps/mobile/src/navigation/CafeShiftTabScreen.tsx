import React from 'react';
import { CafeCashHandoverScreen } from '../screens/cafe/manager/CafeCashHandoverScreen';
import { CafeRouteGuard } from '../components/cafe/CafeRouteGuard';

/** Counter bottom tab — sole place for biller open/close shift (Bill tab is POS only). */
export function CafeShiftTabScreen() {
  return (
    <CafeRouteGuard route="CafeCashHandover">
      <CafeCashHandoverScreen embeddedShiftTab />
    </CafeRouteGuard>
  );
}
