import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { DepotChildScreen, DepotPillTabs } from '../../components/manufacturing/depot-child-ui';
import { tradeDeskScreenStyle, TRADE_DESK } from '../../theme/mfg-tokens';
import type { DepotStackParamList } from '../../navigation/types';
import { DepotOpsMonitorScreen } from './DepotOpsMonitorScreen';
import { spacing } from '../../theme/design-tokens';

type Seg = 'odometer' | 'hygiene' | 'attendance' | 'expenses';

export function DepotMonitorTabScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<DepotStackParamList>>();
  const [seg, setSeg] = useState<Seg>('odometer');

  return (
    <View style={[tradeDeskScreenStyle(), { flex: 1 }]}>
      <DepotChildScreen eyebrow="Depot & branches" title="Monitor" />
      <DepotPillTabs
        value={seg}
        onChange={setSeg}
        options={[
          { id: 'odometer', label: 'Odometer' },
          { id: 'hygiene', label: 'Hygiene' },
          { id: 'attendance', label: 'Attendance' },
          { id: 'expenses', label: 'Expenses' },
        ]}
      />
      {seg === 'expenses' ? (
        <View style={styles.expensePane}>
          <Text style={styles.expenseHint}>
            Approve depot and outlet expenses, fuel slips, and petty cash from the full expenses desk.
          </Text>
          <Pressable style={styles.expenseBtn} onPress={() => navigation.navigate('DepotExpenses')}>
            <Text style={styles.expenseBtnText}>Open expenses</Text>
          </Pressable>
        </View>
      ) : seg === 'attendance' ? (
        <View style={styles.expensePane}>
          <Text style={styles.expenseHint}>
            Face check-in and outlet attendance are recorded on branch manager apps. Review odometer and hygiene here.
          </Text>
        </View>
      ) : (
        <DepotOpsMonitorScreen embedded monitorTab={seg === 'hygiene' ? 'hygiene' : 'odometer'} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  expensePane: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  expenseHint: { fontSize: 14, color: TRADE_DESK.muted, lineHeight: 20 },
  expenseBtn: {
    marginTop: spacing.lg,
    backgroundColor: TRADE_DESK.forestDeep,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  expenseBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
