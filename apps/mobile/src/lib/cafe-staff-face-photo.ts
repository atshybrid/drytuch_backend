import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { ApiError } from '@gumasta/mobile-api';
import { cafeApi } from './api';
import { unwrapData } from './unwrap';

export async function pickStaffFacePhotoFromCamera(): Promise<{
  uri: string;
  name: string;
  type: string;
} | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera', 'Allow camera to capture the employee face photo.');
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    quality: 0.85,
    allowsEditing: true,
    aspect: [3, 4],
    cameraType: ImagePicker.CameraType.front,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.fileName ?? `staff-face-${Date.now()}.jpg`,
    type: asset.mimeType ?? 'image/jpeg',
  };
}

export async function uploadStaffFaceEnrollment(staffId: string): Promise<string | null> {
  const file = await pickStaffFacePhotoFromCamera();
  if (!file) return null;
  try {
    const res = await cafeApi.uploadStaffFacePhoto(staffId, file);
    const data = unwrapData<{ photoUrl?: string; message?: string }>(res.data);
    Alert.alert(
      'Submitted for approval',
      data.message ?? 'Cafe admin must approve this face photo before check-in works.',
    );
    return data.photoUrl ?? null;
  } catch (e) {
    const msg = e instanceof ApiError ? e.message : 'Face upload failed';
    Alert.alert('Face upload failed', msg);
    throw e;
  }
}

export async function submitSelfFaceEnrollment(): Promise<boolean> {
  const file = await pickStaffFacePhotoFromCamera();
  if (!file) return false;
  try {
    const res = await cafeApi.submitSelfFaceEnrollment(file);
    const data = unwrapData<{ message?: string }>(res.data);
    Alert.alert(
      'Face submitted',
      data.message ?? 'Waiting for cafe admin approval. You will get check-in after approve.',
    );
    return true;
  } catch (e) {
    const msg = e instanceof ApiError ? e.message : 'Face upload failed';
    Alert.alert('Could not submit face', msg);
    throw e;
  }
}
