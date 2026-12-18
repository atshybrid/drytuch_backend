import React, { useMemo } from 'react';
import { useDockOverlayLock } from './hive-dock';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { PosBottomSheet } from '../pos/PosBottomSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { PULSE_T as T } from './pulse-tokens';
import type { BranchStackParamList } from '../../navigation/types';

type Action = { id: string; label: string; sub: string; icon: MfgIconName; onPress: () => void; accent?: string };

const H_PAD = 16;
const GAP = 10;

export function PulseQuickActionsSheet({
  visible,
  onClose,
  navigation,
  isManager,
  canStock,
  canSales,
  canExpenses,
}: {
  visible: boolean;
  onClose: () => void;
  navigation: NativeStackNavigationProp<BranchStackParamList>;
  isManager: boolean;
  canStock: boolean;
  canSales: boolean;
  canExpenses: boolean;
}) {
  useDockOverlayLock(visible);
  const insets = useSafeAreaInsets();
  const stack = navigation;
  const layout = useMemo(() => {
    const w = Dimensions.get('window').width;
    const contentW = w - H_PAD * 2;
    const cellW = Math.floor((contentW - GAP) / 2);
    return { contentW, cellW };
  }, []);

  const actions: Action[] = [];
  if (canSales) {
    actions.push({
      id: 'sale',
      label: 'New sale',
      sub: isManager ? 'Bill without opening counter' : 'Open billing',
      icon: 'sale',
      accent: T.honey,
      onPress: () => {
        onClose();
        stack.navigate('BranchTabs', { screen: 'BranchSale' });
      },
    });
    actions.push({
      id: 'sale-return',
      label: 'Sale return',
      sub: 'Pick bill & return items',
      icon: 'receipt',
      onPress: () => {
        onClose();
        stack.navigate('BranchSalesReport');
      },
    });
    if (isManager) {
      actions.push({
        id: 'refunds',
        label: 'Pending refunds',
        sub: 'Approve return & cash out',
        icon: 'archive',
        onPress: () => {
          onClose();
          stack.navigate('BranchSaleReturns');
        },
      });
    }
  }
  if (canStock) {
    actions.push({
      id: 'receive',
      label: 'Receive stock',
      sub: 'Inbound & GRN',
      icon: 'inbox',
      onPress: () => {
        onClose();
        stack.navigate('BranchStockInbound', { tab: 'pending' });
      },
    });
    actions.push({
      id: 'request',
      label: 'Request stock',
      sub: 'Ask plant / HQ',
      icon: 'truck',
      onPress: () => {
        onClose();
        stack.navigate('BranchStockRequest');
      },
    });
    actions.push({
      id: 'stock-return',
      label: 'Stock return',
      sub: 'FG back to depot',
      icon: 'archive',
      onPress: () => {
        onClose();
        stack.navigate('BranchTabs', { screen: 'BranchStock', params: { hubTab: 'return' } });
      },
    });
  }
  if (canExpenses) {
    actions.push({
      id: 'expense',
      label: 'Add expense',
      sub: 'Petty cash & bills',
      icon: 'wallet',
      onPress: () => {
        onClose();
        stack.navigate('BranchExpenses', isManager ? { tab: 'pending' } : undefined);
      },
    });
  }
  actions.push({
    id: 'collect',
    label: 'Collect due',
    sub: 'Customer outstanding',
    icon: 'cash',
    onPress: () => {
      onClose();
      stack.navigate('BranchTabs', { screen: 'BranchFinance' });
    },
  });
  actions.push({
    id: 'close',
    label: 'Close day',
    sub: 'Counter handover',
    icon: 'check',
    onPress: () => {
      onClose();
      stack.navigate('BranchCounterHandover');
    },
  });

  const rows = useMemo(() => {
    const out: Action[][] = [];
    for (let i = 0; i < actions.length; i += 2) out.push(actions.slice(i, i + 2));
    return out;
  }, [actions]);

  return (
    <PosBottomSheet
      visible={visible}
      onClose={onClose}
      sheetStyle={[
        styles.sheet,
        { paddingBottom: Math.max(insets.bottom, 12) + 12, backgroundColor: T.surface },
      ]}
    >
      <View style={styles.grab} />
      <Text style={styles.title}>Quick actions</Text>
      <View style={[styles.grid, { width: layout.contentW }]}>
        {rows.map((row, ri) => (
          <View key={ri} style={[styles.gridRow, { width: layout.contentW }]}>
            {row.map((a, ci) => {
              const accent = Boolean(a.accent);
              return (
                <Pressable
                  key={a.id}
                  onPress={a.onPress}
                  style={({ pressed }) => [
                    styles.cell,
                    {
                      width: layout.cellW,
                      marginRight: ci === 0 && row.length > 1 ? GAP : 0,
                    },
                    accent && { backgroundColor: a.accent, borderColor: a.accent },
                    pressed && { opacity: 0.92 },
                  ]}
                >
                  <MfgIcon name={a.icon} size={24} color={accent ? T.honeyInk : T.leaf} />
                  <Text style={[styles.cellLabel, accent && { color: T.honeyInk }]}>{a.label}</Text>
                  <Text
                    style={[styles.cellSub, accent && { color: T.honeyInk, opacity: 0.88 }]}
                    numberOfLines={2}
                  >
                    {a.sub}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </PosBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    maxHeight: '78%',
    paddingHorizontal: H_PAD,
    paddingTop: 10,
    alignItems: 'center',
  },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: T.line, alignSelf: 'center', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '800', color: T.ink, marginBottom: 14, alignSelf: 'flex-start', width: '100%' },
  grid: { paddingBottom: 8, alignSelf: 'center' },
  gridRow: { flexDirection: 'row', marginBottom: GAP },
  cell: {
    minHeight: 112,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 20,
    padding: 14,
    alignItems: 'flex-start',
  },
  cellLabel: { fontSize: 15, fontWeight: '800', color: T.ink, marginTop: 8, width: '100%' },
  cellSub: { fontSize: 12, color: T.muted, lineHeight: 16, marginTop: 4, width: '100%' },
});
