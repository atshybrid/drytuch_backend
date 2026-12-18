import React from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Modal, Portal, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolvePublicUrl } from '../../../lib/media-url';
import { orderSourceLabel } from '../dashboard/DashboardUi';

export type KitchenSheetItem = {
  kotId: string;
  kotNo: string;
  itemIndex: number;
  name: string;
  qty: number;
  readyQty: number;
  imageUrl?: string;
};

export type KitchenTokenSheetGroup = {
  tokenNo: string;
  orderType?: string;
  tableNo?: string;
  customerName?: string;
  items: KitchenSheetItem[];
  allReady: boolean;
  status: string;
  createdAt?: string;
  kots: Array<{
    id: string;
    kotNo: string;
    status: string;
    items: Array<{ qty: number; readyQty: number }>;
  }>;
};

type Props = {
  visible: boolean;
  group: KitchenTokenSheetGroup | null;
  startingKot: boolean;
  markingAll: boolean;
  markingItemKey: string | null;
  onClose: () => void;
  onMarkItem: (kotId: string, itemIndex: number, item: KitchenSheetItem) => void;
  onMarkAll: () => void;
  onStartKot?: (kotId: string) => void;
  needsStartKotIds?: string[];
};

const BRAND = '#7c3aed';

export function KitchenTokenKotSheet({
  visible,
  group,
  startingKot,
  markingAll,
  markingItemKey,
  onClose,
  onMarkItem,
  onMarkAll,
  onStartKot,
  needsStartKotIds = [],
}: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  if (!group) return null;

  const tokenShort = group.tokenNo.replace(/^T-?/i, '') || group.tokenNo;
  const doneCount = group.items.filter((i) => i.readyQty >= i.qty).length;
  const anyBusy = startingKot || markingAll || markingItemKey != null;

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onClose}
        contentContainerStyle={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          margin: 0,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          backgroundColor: theme.colors.surface,
          maxHeight: '92%',
          paddingBottom: insets.bottom + 8,
        }}
      >
        <View
          style={{
            paddingHorizontal: 18,
            paddingTop: 14,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.outlineVariant,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View
              style={{
                minWidth: 58,
                paddingVertical: 8,
                borderRadius: 14,
                backgroundColor: '#ede9fe',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#6d28d9' }}>TOKEN</Text>
              <Text style={{ fontSize: 28, fontWeight: '900', color: BRAND, lineHeight: 32 }}>{tokenShort}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '900' }}>{group.tokenNo}</Text>
              <Text style={{ fontSize: 12, opacity: 0.6, marginTop: 4, fontWeight: '600' }}>
                {orderSourceLabel(group.orderType, group.tableNo, group.customerName)}
              </Text>
              <Text style={{ fontSize: 12, marginTop: 6, fontWeight: '700', color: BRAND }}>
                {doneCount}/{group.items.length} items ready
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} style={{ padding: 4 }}>
              <Icon source="close" size={24} />
            </Pressable>
          </View>
        </View>

        <Text style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 6, fontSize: 12, fontWeight: '800', opacity: 0.5 }}>
          Tap item when ready for counter
        </Text>

        <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
          <View style={{ paddingHorizontal: 14, gap: 10, paddingBottom: 8 }}>
            {group.items.map((item) => {
              const done = item.readyQty >= item.qty;
              const itemKey = `${item.kotId}-${item.itemIndex}`;
              const itemBusy = markingItemKey === itemKey;
              const uri = item.imageUrl ? resolvePublicUrl(item.imageUrl) : undefined;
              return (
                <Pressable
                  key={itemKey}
                  disabled={done || anyBusy}
                  onPress={() => onMarkItem(item.kotId, item.itemIndex, item)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 16,
                    borderWidth: 2,
                    borderColor: done ? '#86efac' : '#e7e5e4',
                    backgroundColor: done ? '#f0fdf4' : theme.colors.surface,
                    opacity: anyBusy && !done && !itemBusy ? 0.55 : 1,
                  }}
                >
                  {uri ? (
                    <Image source={{ uri }} style={{ width: 64, height: 64, borderRadius: 12 }} />
                  ) : (
                    <View
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: 12,
                        backgroundColor: '#ffedd5',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon source="food" size={32} color="#c2410c" />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 16, fontWeight: '900', lineHeight: 22 }} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', marginTop: 4, opacity: 0.65 }}>
                      Qty {item.qty}
                      {item.kotNo ? ` · KOT ${item.kotNo}` : ''}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      borderWidth: 2,
                      borderColor: done ? '#15803d' : BRAND,
                      backgroundColor: done ? '#15803d' : '#fff',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {itemBusy ? (
                      <ActivityIndicator size={18} />
                    ) : done ? (
                      <Icon source="check" size={22} color="#fff" />
                    ) : (
                      <Icon source="hand-pointing-up" size={20} color={BRAND} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 8 }}>
          {needsStartKotIds.length > 0 && onStartKot ? (
            <Button
              mode="outlined"
              loading={startingKot}
              disabled={anyBusy && !startingKot}
              onPress={() => onStartKot(needsStartKotIds[0])}
            >
              Start cooking
            </Button>
          ) : null}
          {!group.allReady ? (
            <Button
              mode="contained"
              loading={markingAll}
              disabled={(anyBusy && !markingAll) || group.allReady}
              buttonColor={BRAND}
              onPress={onMarkAll}
            >
              Mark all ready
            </Button>
          ) : (
            <Button mode="contained-tonal" onPress={onClose}>
              All ready — close
            </Button>
          )}
        </View>
      </Modal>
    </Portal>
  );
}
