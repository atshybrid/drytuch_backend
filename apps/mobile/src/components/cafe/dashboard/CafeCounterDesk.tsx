import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import type { AuthenticatedUser } from '@gumasta/types';
import type { PendingTokenRow } from '../CafePendingTokensList';
import {
  CounterMiniStats,
  CounterQuickActions,
  PrinterStatusBanner,
  SalesHeroCard,
  ShiftStatusBanner,
} from './DashboardUi';
import { CafeCounterLiveTokensCard } from './CafeCounterLiveTokensCard';
import { CafeCounterTokenSheet } from './CafeCounterTokenSheet';
import type { CafeDashboardAccent } from '../../../lib/cafe-dashboard-theme';
import { canAccess } from '../../../lib/cafe-role-access';
import { cafeCanBilling, cafeCanPasses } from '../../../lib/cafe-permissions';
import { useCafeCounterGate } from '../../../lib/cafe-counter-gate-context';
import { canBillOnCounter } from '../../../lib/cafe-counter-status';
import { CafeSettlementPendingCard } from '../CafeSettlementPendingCard';

type Props = {
  user: AuthenticatedUser | null;
  accent: CafeDashboardAccent;
  counterStatus: string;
  deskBillingOpen?: boolean;
  shiftBusinessDate: string;
  requiresPriorSettlement?: boolean;
  shiftSales: number;
  billCount: number;
  paymentSplit: { cash: number; upi: number; card: number };
  stats: { open: number; kots: number };
  tokens: PendingTokenRow[];
  printerOk: boolean;
  sessionOpenedAt?: string | null;
  expectedInDrawer?: number;
  onShiftAction: () => void;
  onNewSale: () => void;
  onVerifyPass: () => void;
  onSellPass: () => void;
  onRecentBills: () => void;
  onVoiceBilling?: () => void;
  onPrinter: () => void;
  onViewAllTokens: () => void;
  onServed: (orderId: string) => Promise<void>;
};

function formatOpened(iso?: string | null) {
  if (!iso) return 'Today';
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function CafeCounterDesk({
  user,
  accent: _accent,
  counterStatus,
  deskBillingOpen,
  shiftBusinessDate,
  requiresPriorSettlement,
  shiftSales,
  billCount,
  paymentSplit,
  stats,
  tokens,
  printerOk,
  sessionOpenedAt,
  expectedInDrawer,
  onShiftAction,
  onNewSale,
  onVerifyPass,
  onSellPass,
  onRecentBills,
  onVoiceBilling,
  onPrinter,
  onViewAllTokens: _onViewAllTokens,
  onServed,
}: Props) {
  const { sessionStatus, counterUiLabel, primaryBlocker, needsPriorSettlement: gateNeedsPrior } =
    useCafeCounterGate();
  const [tokenSheetOpen, setTokenSheetOpen] = useState(false);
  const [selectedToken, setSelectedToken] = useState<PendingTokenRow | null>(null);
  const shiftOpen =
    canBillOnCounter(counterStatus) ||
    canBillOnCounter(sessionStatus) ||
    Boolean(deskBillingOpen);
  const canBill = cafeCanBilling(user);

  const split: Record<string, number> = {};
  if (paymentSplit.cash > 0) split.CASH = paymentSplit.cash;
  if (paymentSplit.upi > 0) split.UPI = paymentSplit.upi;
  if (paymentSplit.card > 0) split.CARD = paymentSplit.card;

  const priorShiftBlocksBilling = Boolean(
    (requiresPriorSettlement || gateNeedsPrior) && !shiftOpen,
  );
  const openSessionBlock =
    primaryBlocker?.code === 'OPEN_SESSION_MUST_CLOSE' ? primaryBlocker : null;
  const settlementPending =
    counterStatus === 'CLOSED_PENDING' || sessionStatus === 'CLOSED_PENDING';

  return (
    <>
      {settlementPending ? (
        <CafeSettlementPendingCard
          shiftBusinessDate={shiftBusinessDate}
          expectedInDrawer={expectedInDrawer}
        />
      ) : null}
      {priorShiftBlocksBilling ? (
        <View
          style={{
            marginBottom: 12,
            padding: 12,
            borderRadius: 12,
            backgroundColor: '#fff7ed',
            borderWidth: 1,
            borderColor: '#fdba74',
          }}
        >
          <Text style={{ fontWeight: '800', color: '#c2410c', fontSize: 14 }}>
            {openSessionBlock ? 'Open counter session' : 'Settlement required'}
          </Text>
          <Text style={{ marginTop: 4, fontSize: 12, color: '#9a3412', opacity: 0.9 }}>
            {openSessionBlock?.message ??
              `Close and settle ${shiftBusinessDate || 'your open session'} on the Shift tab before billing again.`}
          </Text>
        </View>
      ) : null}
      <ShiftStatusBanner
        status={shiftOpen ? 'OPEN' : counterStatus}
        isOpen={shiftOpen}
        subtitle={
          settlementPending
            ? 'Manager or admin must approve before you can bill or open shift'
            : shiftOpen
              ? `Started ${formatOpened(sessionOpenedAt)} · ${billCount} bills this shift`
              : counterUiLabel ||
                (priorShiftBlocksBilling
                  ? 'Close your open counter session before billing again'
                  : 'Open your counter and enter opening cash before billing')
        }
        actionLabel={shiftOpen ? 'Close shift' : 'Open shift'}
        onAction={onShiftAction}
        actionDisabled={settlementPending}
      />

      <SalesHeroCard
        title="Shift sales"
        amount={shiftSales}
        bills={billCount}
        paymentSplit={split}
        heroBg="#1c1917"
      />

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {canAccess(user, 'desk.token_queue') ? (
          <CafeCounterLiveTokensCard
            tokens={tokens}
            onPress={() => {
              setSelectedToken(null);
              setTokenSheetOpen(true);
            }}
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={{ flex: 1 }}>
          <CounterMiniStats
            items={[{ key: 'kot', label: 'KOTs', value: stats.kots, icon: 'chef-hat' }]}
          />
        </View>
      </View>

      <CounterQuickActions
        variant="grid"
        actions={[
          {
            key: 'sale',
            label: '+ New Sale',
            icon: 'plus-circle',
            tone: 'green',
            onPress: onNewSale,
            disabled: !shiftOpen || !canBill,
          },
          {
            key: 'verify',
            label: 'Verify Pass',
            icon: 'qrcode-scan',
            tone: 'blue',
            onPress: onVerifyPass,
            disabled: !canAccess(user, 'route.CafePassVerify'),
          },
          {
            key: 'sell',
            label: 'Sell Pass',
            icon: 'ticket-confirmation',
            tone: 'orange',
            onPress: onSellPass,
            disabled: !cafeCanPasses(user),
          },
          {
            key: 'bills',
            label: 'Recent Bills',
            icon: 'receipt',
            tone: 'blue',
            onPress: onRecentBills,
            disabled: !canAccess(user, 'route.CafeBills'),
          },
          ...(onVoiceBilling && canAccess(user, 'route.CafeVoiceBilling')
            ? [
                {
                  key: 'voice',
                  label: 'Voice billing',
                  icon: 'microphone',
                  tone: 'green' as const,
                  onPress: onVoiceBilling,
                  disabled: !shiftOpen || !canBill,
                },
              ]
            : []),
        ]}
      />

      <CafeCounterTokenSheet
        visible={tokenSheetOpen}
        tokens={tokens}
        selected={selectedToken}
        canManage={canBill && shiftOpen}
        onClose={() => {
          setTokenSheetOpen(false);
          setSelectedToken(null);
        }}
        onSelect={setSelectedToken}
        onServed={onServed}
      />

      {!printerOk ? <PrinterStatusBanner onConnect={onPrinter} /> : null}
    </>
  );
}
