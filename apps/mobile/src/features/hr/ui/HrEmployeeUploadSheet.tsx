import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ManagerBottomSheet } from '../../../components/manufacturing/branch-manager-dashboard';
import { MaterialIcon } from '../../../components/material-icon';
import { MfgIcon } from '../../../components/mfg-icons';
import type { HrUploadSource } from '../hr-employee-documents';
import type { DocType } from '../types';
import { B } from '../theme';

export function HrEmployeeUploadSheet({
  visible,
  docType,
  onClose,
  onPick,
}: {
  visible: boolean;
  docType: DocType | null;
  onClose: () => void;
  onPick: (source: HrUploadSource) => void;
}) {
  if (!docType) return null;
  const isPhoto = docType === 'PHOTO';
  const title = isPhoto ? 'Profile photo for ID card' : 'Upload document';

  const row = (source: HrUploadSource, icon: React.ReactNode, label: string, sub: string) => (
    <Pressable
      key={source}
      onPress={() => onPick(source)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.92 }]}
    >
      <View style={styles.iconWrap}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{label}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      <MfgIcon name="chevron-right" size={20} color={B.muted} />
    </Pressable>
  );

  return (
    <ManagerBottomSheet
      visible={visible}
      title={title}
      subtitle={
        isPhoto
          ? 'Passport-style photo for printed ID — not the face-attendance selfie.'
          : 'Clear scan or photo. Re-upload replaces the previous file.'
      }
      onClose={onClose}
    >
      <View style={styles.body}>
        {row('camera', <MaterialIcon name="camera" size={22} color={B.green} />, 'Take photo', 'Camera')}
        {row(
          'gallery',
          <MaterialIcon name="image" size={22} color={B.green} />,
          'Choose from gallery',
          'JPG or PNG',
        )}
        {!isPhoto
          ? row(
              'pdf',
              <MfgIcon name="document" size={22} color={B.green} />,
              'Upload PDF',
              'For bank proof or agreements',
            )
          : null}
      </View>
    </ManagerBottomSheet>
  );
}

const styles = {
  body: { paddingHorizontal: 16, gap: 10, paddingBottom: 16 },
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    backgroundColor: B.surface,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: B.greenSoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  rowTitle: { fontSize: 16, fontWeight: '700' as const, color: B.ink },
  rowSub: { fontSize: 13, color: B.muted, marginTop: 2 },
};
