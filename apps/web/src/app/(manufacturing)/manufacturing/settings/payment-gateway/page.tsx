'use client';

import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { getMfgPermissions, mfgCanManage } from '@/lib/mfg-permissions';
import { PaymentGatewayPageInner } from './PaymentGatewayPageInner';

export default function PaymentGatewaySettingsPage() {
  const canManage = mfgCanManage(getMfgPermissions());
  return (
    <MfgRoleGate allowed={canManage}>
      <PaymentGatewayPageInner />
    </MfgRoleGate>
  );
}
