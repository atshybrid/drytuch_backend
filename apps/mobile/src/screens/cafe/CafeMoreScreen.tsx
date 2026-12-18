import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { navigateFromCafeTab } from '../../navigation/cafe-stack-nav';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'react-native-paper';
import { useAuth } from '../../lib/auth-context';
import { getCafeMoreSections, type CafeMoreEntry } from '../../lib/cafe-more-sections';
import { getMoreHero } from '../../lib/cafe-more-control';
import { CafeStackParamList, CafeTabParamList } from '../../navigation/types';
import { CafeRouteGuard } from '../../components/cafe/CafeRouteGuard';
import {
  ControlCenterHeader,
  ControlCenterHero,
  ControlCenterModuleGroup,
  ControlCenterModuleRow,
  ControlCenterSearchBar,
  ControlCenterSectionTitle,
} from '../../components/cafe/CafeControlCenterUi';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';

export function CafeMoreScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<
    CompositeNavigationProp<
      BottomTabNavigationProp<CafeTabParamList, 'CafeMore'>,
      NativeStackNavigationProp<CafeStackParamList>
    >
  >();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const hero = getMoreHero(user);
  const [approvalBadge, setApprovalBadge] = useState<number | undefined>();

  const loadBadges = useCallback(async () => {
    try {
      const res = await cafeApi.cashPendingCounts();
      const pc = unwrapData<{ total?: number }>(res.data);
      const n = Number(pc.total ?? 0);
      setApprovalBadge(n > 0 ? n : undefined);
    } catch {
      setApprovalBadge(undefined);
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadBadges(); }, [loadBadges]));

  const sections = getCafeMoreSections(user, { approvals: approvalBadge });
  const isBottomTabMore = navigation.getParent()?.getState()?.type === 'tab';

  function openItem(item: CafeMoreEntry) {
    const go = (name: keyof CafeStackParamList, params?: object) => {
      navigateFromCafeTab(navigation, name, params);
    };
    if (item.passSale) {
      go('CafePassSale');
      return;
    }
    if (item.route) go(item.route);
  }

  return (
    <CafeRouteGuard route="CafeMore">
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <ControlCenterHeader
          showBack={!isBottomTabMore}
          onSearch={() => navigateFromCafeTab(navigation, 'CafeGlobalSearch')}
          onProfile={() => navigateFromCafeTab(navigation, 'CafeAccount')}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        >
          <ControlCenterHero hero={hero} />
          <ControlCenterSearchBar onPress={() => navigateFromCafeTab(navigation, 'CafeGlobalSearch')} />
          {sections.map((section) => (
            <View key={section.id}>
              <ControlCenterSectionTitle title={section.title} />
              <ControlCenterModuleGroup>
                {section.items.map((item, index) => (
                  <ControlCenterModuleRow
                    key={item.key}
                    item={item}
                    isLast={index === section.items.length - 1}
                    onPress={() => openItem(item)}
                  />
                ))}
              </ControlCenterModuleGroup>
            </View>
          ))}
        </ScrollView>
      </View>
    </CafeRouteGuard>
  );
}
