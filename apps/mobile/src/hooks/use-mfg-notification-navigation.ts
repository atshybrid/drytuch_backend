import { useEffect } from 'react';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import type { MfgDeskNotifyData } from '../lib/mfg-desk-notify';
import {
  readInitialMfgNotifeePress,
  subscribeMfgNotifeePress,
} from '../lib/mfg-notifee-desk';
import type { BranchStackParamList } from '../navigation/types';
import type { BranchTabParamList } from '../navigation/types';

function notificationsSupported(): boolean {
  return Constants.appOwnership !== 'expo';
}

function navigateFromNotify(
  navigation: NavigationProp<ParamListBase>,
  data: MfgDeskNotifyData,
) {
  const route = data.route;
  switch (route.target) {
    case 'HrInbox':
      navigation.navigate('HrInbox' as keyof BranchStackParamList);
      break;
    case 'BranchCounterHandover':
      navigation.navigate('BranchCounterHandover' as keyof BranchStackParamList);
      break;
    case 'BranchExpenses':
      navigation.navigate('BranchExpenses' as keyof BranchStackParamList);
      break;
    case 'OwnerStockRequests':
      navigation.navigate('OwnerStockRequests' as keyof BranchStackParamList);
      break;
    case 'OwnerInterCompanyPo':
      navigation.navigate('OwnerInterCompanyPo' as keyof BranchStackParamList);
      break;
    case 'BranchStockInbound':
      navigation.navigate('BranchStockInbound' as keyof BranchStackParamList);
      break;
    case 'BranchTabs': {
      const tab = route.tab as keyof BranchTabParamList | undefined;
      if (tab) {
        navigation.navigate('BranchTabs' as keyof BranchStackParamList, { screen: tab });
      } else {
        navigation.navigate('BranchTabs' as keyof BranchStackParamList);
      }
      break;
    }
    default:
      break;
  }
}

/** Tap manufacturing notification (Notifee rich alerts) → open the right screen. */
export function useMfgNotificationNavigation() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();

  useEffect(() => {
    if (!notificationsSupported()) return;

    const unsub = subscribeMfgNotifeePress((data) => {
      navigateFromNotify(navigation, data);
    });

    void readInitialMfgNotifeePress().then((data) => {
      if (data) navigateFromNotify(navigation, data);
    });

    return unsub;
  }, [navigation]);
}
