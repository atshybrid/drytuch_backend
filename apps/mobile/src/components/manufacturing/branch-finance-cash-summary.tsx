/**
 * Branch Finance — four numbers: manager, billers, total, bank deposit max (matches web).
 */
import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import {
  CashLedgerCashOverview,
  type CashDeskBillerRow,
  type CashLedgerSummary,
} from './branch-cash-ledger-ui';
import { MfgIcon } from '../mfg-icons';
import { BranchCashFlowNote } from './branch-cash-flow-note';
import { BRANCH_CASH_COPY } from '../../lib/branch-cash-copy';

export type BranchFinanceCashSummaryProps = {
  summary: CashLedgerSummary;
  billers: CashDeskBillerRow[];
  bank: number;
  upi: number;
  loadError?: string | null;
  showCountersLink?: boolean;
  onOpenCounters?: () => void;
  onOpenCashLedger?: () => void;
};

export function BranchFinanceCashSummary(props: BranchFinanceCashSummaryProps) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <Text variant="titleSmall" style={styles.sectionTitle}>
        Branch cash now
      </Text>
      <Text variant="bodySmall" style={[styles.sectionHint, { color: theme.colors.onSurfaceVariant }]}>
        {BRANCH_CASH_COPY.flowSummary}
      </Text>

      <CashLedgerCashOverview summary={props.summary} billers={props.billers} />

      <BranchCashFlowNote embedded />

      {props.showCountersLink && props.onOpenCounters ? (
        <Pressable onPress={props.onOpenCounters} style={styles.linkRow}>
          <MfgIcon name="wallet" size={18} color={TRADE_DESK.forest} />
          <Text style={styles.linkText}>Approve biller handovers</Text>
          <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
        </Pressable>
      ) : null}

      {props.onOpenCashLedger ? (
        <Pressable onPress={props.onOpenCashLedger} style={styles.linkRow}>
          <MfgIcon name="cash" size={18} color={TRADE_DESK.forest} />
          <Text style={styles.linkText}>Cash ledger — period in / out & deposits</Text>
          <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
        </Pressable>
      ) : null}

      <View style={styles.digitalRow}>
        <View style={styles.digitalCell}>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Bank (ledger)
          </Text>
          <Text variant="titleMedium" style={{ fontWeight: '700', color: '#1565C0' }}>
            {formatInr(props.bank)}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
            Not physical safe cash
          </Text>
        </View>
        <View style={styles.digitalCell}>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            UPI (ledger)
          </Text>
          <Text variant="titleMedium" style={{ fontWeight: '700' }}>
            {formatInr(props.upi)}
          </Text>
        </View>
      </View>

      {props.loadError ? (
        <Text variant="bodySmall" style={{ color: '#DC2626', marginTop: spacing.sm }}>
          {props.loadError} — pull down to retry
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontWeight: '800',
    color: TRADE_DESK.text,
    marginBottom: 4,
  },
  sectionHint: {
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  linkText: {
    flex: 1,
    fontWeight: '600',
    color: TRADE_DESK.forest,
    fontSize: 14,
  },
  digitalRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  digitalCell: {
    flex: 1,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
});
