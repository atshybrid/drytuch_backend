import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { ApiError } from '@gumasta/mobile-api';
import { manufacturingApi } from './api';
import { recognizeOdometerForManagerPick } from './fleet-odometer-device-ocr';
import { unwrapData } from './unwrap';
export type FleetOdometerReadingType = 'DAY_START' | 'DAY_END' | 'TRIP_START' | 'TRIP_END';

export const FLEET_ODOMETER_OCR_TIMEOUT_MS = 90_000;

export type FleetOdometerBusyPhase = null | 'camera' | 'capture' | 'ocr' | 'save';

const GPS_WAIT_MS = 3500;

/** Copy camera temp file to cache — some OEMs delete the picker URI before multipart upload finishes. */
export async function fleetOdometerPersistPhotoUri(sourceUri: string): Promise<string> {
  const trimmed = sourceUri?.trim();
  if (!trimmed) return sourceUri;
  const cache = FileSystem.cacheDirectory;
  if (!cache) return trimmed;
  const dest = `${cache}odometer-${Date.now()}.jpg`;
  try {
    await FileSystem.copyAsync({ from: trimmed, to: dest });
    const info = await FileSystem.getInfoAsync(dest);
    if (info.exists && (info.size ?? 0) > 0) return dest;
  } catch {
    // fall through
  }
  return trimmed;
}

export async function fleetOdometerQuickGps(): Promise<{ lat: string; lng: string }> {
  try {
    return await fleetOdometerWithTimeout(
      fleetOdometerQuickGpsInner(),
      GPS_WAIT_MS,
      'GPS skipped',
    );
  } catch {
    return { lat: '', lng: '' };
  }
}

async function fleetOdometerQuickGpsInner(): Promise<{ lat: string; lng: string }> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return { lat: '', lng: '' };
  const last = await Location.getLastKnownPositionAsync();
  if (last) {
    return { lat: String(last.coords.latitude), lng: String(last.coords.longitude) };
  }
  const loc = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Low,
    mayShowUserSettingsDialog: false,
  });
  return { lat: String(loc.coords.latitude), lng: String(loc.coords.longitude) };
}

export function fleetOdometerWithTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise
      .then((v) => {
        clearTimeout(timer);
        resolve(v);
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

export function fleetOdometerBusyMessage(phase: FleetOdometerBusyPhase): string {
  if (phase === 'camera') return 'Opening camera…';
  if (phase === 'capture') return 'Capturing photo…';
  if (phase === 'ocr') return 'Reading odometer digits…';
  if (phase === 'save') return 'Saving reading…';
  return '';
}

export async function fleetOdometerRequestCameraPermission(): Promise<boolean> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  return status === 'granted';
}

export async function fleetOdometerTakePhoto(): Promise<string | null> {
  const granted = await fleetOdometerRequestCameraPermission();
  if (!granted) return null;

  const picked = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
  });
  if (picked.canceled || !picked.assets[0]?.uri) return null;
  return fleetOdometerPersistPhotoUri(picked.assets[0].uri);
}

export async function fleetOdometerPickFromGallery(): Promise<string | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') return null;

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
  });
  if (picked.canceled || !picked.assets[0]?.uri) return null;
  return fleetOdometerPersistPhotoUri(picked.assets[0].uri);
}

export function fleetOdometerScanErrorMessage(e: unknown): string {
  if (e instanceof ApiError && e.status === 0) {
    return 'Network — dev:api + android:reverse or same Wi‑Fi';
  }
  if (e instanceof ApiError) return e.message.slice(0, 140);
  if (e instanceof Error) return e.message.slice(0, 140);
  return 'Scan failed';
}

export async function fleetOdometerRunOcr(uri: string, lastKnownKm: number) {
  return fleetOdometerWithTimeout(
    recognizeOdometerForManagerPick(uri, lastKnownKm),
    FLEET_ODOMETER_OCR_TIMEOUT_MS,
    'OCR timed out — check API on Mac and try again',
  );
}

const FLEET_SAVE_TIMEOUT_MS = 120_000;

function fleetSaveErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return fleetOdometerScanErrorMessage(e);
    return e.message.slice(0, 160);
  }
  if (e instanceof Error) return e.message.slice(0, 160);
  return 'Could not save reading — try again';
}

export async function fleetOdometerSaveReading(params: {
  photoUri: string;
  vehicleId: string;
  retailBranchId: string;
  logDate: string;
  readingType: FleetOdometerReadingType;
  selectedKm: number;
  liveOcrText: string;
}): Promise<number> {
  const { lat: captureLat, lng: captureLng } = await fleetOdometerQuickGps();
  const uploadUri = await fleetOdometerPersistPhotoUri(params.photoUri);
  const file = { uri: uploadUri, name: `odometer-${Date.now()}.jpg`, type: 'image/jpeg' };
  const fields = {
    vehicleId: params.vehicleId,
    retailBranchId: params.retailBranchId,
    logDate: params.logDate,
    readingType: params.readingType,
    captureLat,
    captureLng,
    clientOcrText: params.liveOcrText,
    deviceSuggestedKm: String(params.selectedKm),
    skipServerOcr: '1',
    confirmOdometerKm: String(params.selectedKm),
  };

  const upload = () => manufacturingApi.fleetScanOdometer(file, fields);

  let res;
  try {
    res = await fleetOdometerWithTimeout(upload(), FLEET_SAVE_TIMEOUT_MS, 'Save timed out — check network');
  } catch (e) {
    const retry =
      (e instanceof ApiError && (e.status === 0 || e.status >= 500)) ||
      (e instanceof Error && /timed out|network/i.test(e.message));
    if (!retry) throw new Error(fleetSaveErrorMessage(e));
    res = await fleetOdometerWithTimeout(upload(), FLEET_SAVE_TIMEOUT_MS, 'Save timed out — check network');
  }

  const data = unwrapData<{
    log?: { id?: string; odometerKm?: number };
    requiresConfirm?: boolean;
  }>(res.data);

  const km = data.log?.odometerKm ?? params.selectedKm;
  if (data.requiresConfirm && data.log?.id) {
    try {
      await manufacturingApi.fleetConfirmOdometer(data.log.id, params.selectedKm);
    } catch (e) {
      throw new Error(fleetSaveErrorMessage(e));
    }
  }
  return km;
}
