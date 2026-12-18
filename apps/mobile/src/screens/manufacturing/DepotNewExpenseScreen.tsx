import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BranchExpenseCreateForm } from '../../components/manufacturing/branch-expense-form-ui';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';

export function DepotNewExpenseScreen() {
  const navigation = useNavigation();
  const { desk } = useTradeDepotDesk();
  const branches = desk?.retailBranches ?? [];
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');

  if (!desk) return <LoadingState message="Loading…" />;
  if (!branches.length) {
    return (
      <TradeDeskSafeScreen style={{ flex: 1, padding: spacing.xl }}>
        <Text style={{ color: TRADE_DESK.text }}>Add a retail outlet under this child company first.</Text>
      </TradeDeskSafeScreen>
    );
  }

  const branch = branches.find((b) => b.id === branchId) ?? branches[0];

  return (
    <View style={{ flex: 1 }}>
      {branches.length > 1 ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, backgroundColor: TRADE_DESK.bg }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted }}>Book to outlet</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {branches.map((b) => (
              <Pressable
                key={b.id}
                onPress={() => setBranchId(b.id)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: branchId === b.id ? TRADE_DESK.primary : TRADE_DESK.border,
                  backgroundColor: branchId === b.id ? '#F3E6D2' : '#fff',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600' }}>{b.code}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <BranchExpenseCreateForm
        branchId={branch.id}
        branchName={branch.name}
        managerDesk
        onBack={() => navigation.goBack()}
        onSubmitted={() => navigation.goBack()}
      />
    </View>
  );
}
