import React from 'react';
import { ScrollView, View } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { Card, Icon, List, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBranch } from '../../lib/branch-context';
import { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';

export function BranchPickerScreen() {
  const { branches, selectBranch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
        <Text variant="headlineMedium" style={{ fontWeight: '800' }}>Choose branch</Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
          Your assigned retail outlets
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        {branches.map((b) => (
          <Card
            key={b.id}
            mode="elevated"
            style={{ marginBottom: spacing.sm }}
            onPress={async () => {
              await selectBranch(b.id);
              navigation.replace('BranchTabs');
            }}
          >
            <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Icon source="store-outline" size={28} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Text variant="titleMedium" style={{ fontWeight: '700' }}>{b.name}</Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, fontFamily: 'monospace' }}>{b.code}</Text>
              </View>
              <List.Icon icon="chevron-right" />
            </Card.Content>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}
