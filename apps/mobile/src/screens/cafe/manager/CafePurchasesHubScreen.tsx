import React from 'react';
import { List, Text } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppScreen } from '../../../components/ui/AppScreen';
import { CafeStackParamList } from '../../../navigation/types';

export function CafePurchasesHubScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();

  return (
    <AppScreen scroll>
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 4 }}>Purchases</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>
        Suppliers, purchase orders, receiving into stock
      </Text>
      <List.Section>
        <List.Item
          title="Purchase orders"
          description="Create, approve, receive goods"
          left={(p) => <List.Icon {...p} icon="file-document-outline" />}
          onPress={() => navigation.navigate('CafePurchaseOrders')}
        />
        <List.Item
          title="Suppliers"
          description="Vendors, GSTIN, payment terms"
          left={(p) => <List.Icon {...p} icon="truck-delivery" />}
          onPress={() => navigation.navigate('CafeSuppliers')}
        />
      </List.Section>
    </AppScreen>
  );
}
