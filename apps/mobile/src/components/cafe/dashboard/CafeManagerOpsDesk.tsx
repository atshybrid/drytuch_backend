import React from 'react';
import type { AuthenticatedUser } from '@gumasta/types';
import type { CafeOrderWorkflowMode, PendingTokenRow } from '../CafePendingTokensList';
import { CafePendingTokensList } from '../CafePendingTokensList';
import {
  ApprovalBanner,
  CompactPrimaryButton,
  NeedsAttentionList,
  OpsKpiStrip,
} from './DashboardUi';
import type { CafeDashboardAccent } from '../../../lib/cafe-dashboard-theme';
import { canAccess } from '../../../lib/cafe-role-access';
import { cafeCanBilling, cafeCanCashApprove } from '../../../lib/cafe-permissions';
import { CafeManagerApprovalsCard } from '../CafeManagerApprovalsCard';

type Props = {
  user: AuthenticatedUser | null;
  accent: CafeDashboardAccent;
  stats: { open: number; bills: number; sales: number; kots: number; tableOrders?: number };
  tokens: PendingTokenRow[];
  pendingTotal: number;
  handoverCount: number;
  expensePending?: number;
  lowStock: number;
  draftPayroll: number;
  expiringPasses: number;
  onApprovals: () => void;
  onNewSale: () => void;
  onViewAllTokens: () => void;
  onServed: (orderId: string) => Promise<void>;
  onMarkReady?: (orderId: string) => Promise<void>;
  orderWorkflow?: CafeOrderWorkflowMode;
  onLowStock: () => void;
  onPasses: () => void;
  onPayroll: () => void;
};

export function CafeManagerOpsDesk({
  user,
  accent,
  stats,
  tokens,
  pendingTotal,
  handoverCount,
  expensePending = 0,
  lowStock,
  draftPayroll,
  expiringPasses,
  onApprovals,
  onNewSale,
  onViewAllTokens,
  onServed,
  onMarkReady,
  orderWorkflow = 'STANDARD',
  onLowStock,
  onPasses,
  onPayroll,
}: Props) {
  const canBill = cafeCanBilling(user);
  const approvalDetail = [
    handoverCount > 0 ? `Counter settlement (${handoverCount})` : '',
    expensePending > 0 ? `Expense (${expensePending})` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const attention: Array<{
    key: string;
    title: string;
    subtitle: string;
    tone?: 'warn';
    onPress?: () => void;
  }> = [];
  if (lowStock > 0 && canAccess(user, 'route.CafeInventoryAdmin')) {
    attention.push({
      key: 'low',
      title: 'Low stock items',
      subtitle: `${lowStock} materials at or below reorder level`,
      tone: 'warn',
      onPress: onLowStock,
    });
  }
  if (expiringPasses > 0 && canAccess(user, 'route.CafePassesList')) {
    attention.push({
      key: 'pass',
      title: 'Passes expiring',
      subtitle: `${expiringPasses} pass${expiringPasses > 1 ? 'es' : ''} expiring soon`,
      tone: 'warn',
      onPress: onPasses,
    });
  }
  if (draftPayroll > 0 && canAccess(user, 'route.CafePayroll')) {
    attention.push({
      key: 'pay',
      title: 'Draft payroll',
      subtitle: `${draftPayroll} run${draftPayroll > 1 ? 's' : ''} pending`,
      onPress: onPayroll,
    });
  }

  return (
    <>
      {cafeCanCashApprove(user) ? (
        <>
          <CafeManagerApprovalsCard
            pendingTotal={pendingTotal}
            handoverCount={handoverCount}
            onOpenApprovals={onApprovals}
          />
          <ApprovalBanner
            total={pendingTotal}
            detail={approvalDetail || `${pendingTotal} items waiting`}
            onPress={onApprovals}
          />
        </>
      ) : null}

      <OpsKpiStrip
        accent={accent}
        items={[
          { label: 'Open KOTs', value: stats.kots },
          { label: 'Tokens waiting', value: tokens.length },
          { label: 'Table orders', value: stats.tableOrders ?? stats.open },
        ]}
      />

      {canBill ? <CompactPrimaryButton label="+ New Sale" onPress={onNewSale} /> : null}

      {canAccess(user, 'desk.token_queue') ? (
        <CafePendingTokensList
          tokens={tokens}
          canManage={canBill}
          variant="dashboard"
          sectionTitle={orderWorkflow === 'SIMPLE' ? 'Order manager' : "Today's tokens"}
          maxItems={5}
          onViewAll={onViewAllTokens}
          orderWorkflow={orderWorkflow}
          onMarkReady={onMarkReady ? (id) => void onMarkReady(id) : undefined}
          onServed={(id) => void onServed(id)}
        />
      ) : null}

      <NeedsAttentionList items={attention} />
    </>
  );
}
