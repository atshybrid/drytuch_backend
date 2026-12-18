import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { BRANCH_CASH_COPY } from '../../lib/branch-cash-copy';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

export function BranchCashFlowNote({ embedded }: { embedded?: boolean }) {
  return (
    <View style={[styles.wrap, embedded && styles.wrapEmbedded]}>
      <Text style={styles.title}>How transactions hit the ledger</Text>
      <Text style={styles.body}>{BRANCH_CASH_COPY.flowSummary}</Text>
      <Text style={styles.hint}>{BRANCH_CASH_COPY.ledgerBalanceHint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  wrapEmbedded: {
    marginHorizontal: 0,
  },
  title: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: TRADE_DESK.muted,
    textTransform: 'uppercase',
  },
  body: {
    fontSize: 12,
    fontWeight: '600',
    color: TRADE_DESK.text,
    marginTop: 8,
    lineHeight: 18,
  },
  hint: {
    fontSize: 10,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    marginTop: 8,
    lineHeight: 15,
  },
});
