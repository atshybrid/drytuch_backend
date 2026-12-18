import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ManagerBottomSheet } from '../../components/manufacturing/branch-manager-dashboard';
import { MaterialIcon } from '../../components/material-icon';
import { MfgIcon } from '../../components/mfg-icons';
import { spacing } from '../../theme/design-tokens';
import { PROFILE_T } from './profile-tokens';
import type { ProfileDocKey, UploadSource } from './types';

const DOC_TITLES: Record<ProfileDocKey, string> = {
  PHOTO: 'Add profile photo (ID card)',
  AADHAAR: 'Upload Aadhaar',
  PAN: 'Upload PAN card',
  BANK_ACCOUNT: 'Upload bank proof',
};

export function ProfileUploadSheet({
  visible,
  docKey,
  onClose,
  onPick,
}: {
  visible: boolean;
  docKey: ProfileDocKey | null;
  onClose: () => void;
  onPick: (source: UploadSource) => void;
}) {
  if (!docKey) return null;
  const isPhoto = docKey === 'PHOTO';

  const row = (source: UploadSource, icon: React.ReactNode, title: string, sub: string) => (
    <Pressable
      key={source}
      onPress={() => onPick(source)}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: PROFILE_T.line,
          backgroundColor: PROFILE_T.surface,
        },
        pressed && { opacity: 0.92 },
      ]}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          backgroundColor: PROFILE_T.leafSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: PROFILE_T.ink }}>{title}</Text>
        <Text style={{ fontSize: 13, color: PROFILE_T.muted, marginTop: 2 }}>{sub}</Text>
      </View>
      <MfgIcon name="chevron-right" size={20} color={PROFILE_T.muted} />
    </Pressable>
  );

  return (
    <ManagerBottomSheet
      visible={visible}
      title={DOC_TITLES[docKey]}
      subtitle="Choose how to upload. Clear, full-frame photo works best."
      onClose={onClose}
    >
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.lg }}>
        {row('camera', <MaterialIcon name="camera" size={22} color={PROFILE_T.leaf} />, 'Take photo', 'Use camera')}
        {row(
          'gallery',
          <MaterialIcon name="image" size={22} color={PROFILE_T.leaf} />,
          'Choose from gallery',
          'JPG or PNG',
        )}
        {!isPhoto
          ? row(
              'pdf',
              <MfgIcon name="document" size={22} color={PROFILE_T.leaf} />,
              'Upload PDF',
              'Bank passbook or statement',
            )
          : null}
      </View>
    </ManagerBottomSheet>
  );
}
