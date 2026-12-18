import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ManagerBottomSheet } from '../../components/manufacturing/branch-manager-dashboard';
import { spacing } from '../../theme/design-tokens';
import { PROFILE_T } from './profile-tokens';

export function ProfileRemoveSheet({
  visible,
  label,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  label: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ManagerBottomSheet visible={visible} title="Remove document?" subtitle={label} onClose={onClose}>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md }}>
        <Text style={{ fontSize: 14, color: PROFILE_T.muted, lineHeight: 20 }}>
          HR will no longer see this file on your profile. You can upload a new one anytime.
        </Text>
        <Pressable
          onPress={onConfirm}
          disabled={busy}
          style={({ pressed }) => [
            {
              paddingVertical: 14,
              borderRadius: 12,
              backgroundColor: PROFILE_T.remove,
              alignItems: 'center',
              opacity: busy ? 0.6 : 1,
            },
            pressed && { opacity: 0.9 },
          ]}
        >
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{busy ? 'Removing…' : 'Remove'}</Text>
        </Pressable>
        <Pressable
          onPress={onClose}
          disabled={busy}
          style={{
            paddingVertical: 14,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: PROFILE_T.line,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: PROFILE_T.ink, fontWeight: '700', fontSize: 16 }}>Cancel</Text>
        </Pressable>
      </View>
    </ManagerBottomSheet>
  );
}
