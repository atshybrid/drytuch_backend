import React from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MyProfileScreen } from '../../features/profile/MyProfileScreen';
import { useProfileAdapter } from '../../features/profile/useProfileAdapter';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCanLeaveSelf } from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import { useBranch } from '../../lib/branch-context';
import type { BranchStackParamList } from '../../navigation/types';

export function BranchMyProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { user } = useAuth();
  const { branch } = useBranch();
  const permissions = getUserPermissions(user);
  const navProfile = getBranchNavProfile(permissions, branch?.deskRole);
  const documentsUploadOnly = navProfile === 'manager' || navProfile === 'biller';
  const {
    data,
    loading,
    refreshing,
    uploadingKey,
    uploadProgress,
    load,
    upload,
    remove,
    fetchDocumentPreview,
    setRefreshing,
  } = useProfileAdapter();

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <MyProfileScreen
      data={data}
      loading={loading}
      refreshing={refreshing}
      uploadingKey={uploadingKey}
      uploadProgress={uploadProgress}
      onRefresh={() => {
        setRefreshing(true);
        void load();
      }}
      onBack={() => navigation.goBack()}
      onUpload={upload}
      onRemove={remove}
      onFetchDocumentPreview={fetchDocumentPreview}
      documentsUploadOnly={documentsUploadOnly}
      nav={{
        attendance: () =>
          navigation.navigate(
            permissions.includes('manufacture.branch.manage') ? 'BranchAttendance' : 'BranchSelfAttendance',
          ),
        salary: () => navigation.navigate('BranchMyPay'),
        leave: mfgCanLeaveSelf(permissions) ? () => navigation.navigate('BranchMyLeave') : undefined,
      }}
    />
  );
}
