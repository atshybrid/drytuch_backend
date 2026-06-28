import { Platform } from 'react-native';

/**
 * API base URL by device:
 * - iOS Simulator: localhost
 * - Android Emulator: 10.0.2.2
 * - Physical device: set EXPO_PUBLIC_API_HOST to your Mac LAN IP
 */
const HOST = process.env.EXPO_PUBLIC_API_HOST ?? 'localhost';
const host = Platform.OS === 'android' && HOST === 'localhost' ? '10.0.2.2' : HOST;

export const API_BASE_URL = `http://${host}:3000/api/v1`;
