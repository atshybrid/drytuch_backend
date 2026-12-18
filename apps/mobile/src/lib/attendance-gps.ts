import { loadExpoLocation } from './expo-location-lazy';

export type AttendanceGpsCoords = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  source: 'last_known' | 'current';
};

const GPS_TIMEOUT_MS = 12_000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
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

/** Best-effort position for attendance (last known first, then fresh fix with timeout). */
export async function resolveAttendanceGps(): Promise<AttendanceGpsCoords | null> {
  const Location = await loadExpoLocation();
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;

  try {
    const last = await Location.getLastKnownPositionAsync();
    if (last?.coords) {
      const ageMs = Date.now() - (last.timestamp ?? 0);
      if (ageMs < 10 * 60_000) {
        return {
          latitude: last.coords.latitude,
          longitude: last.coords.longitude,
          accuracy: last.coords.accuracy ?? undefined,
          source: 'last_known',
        };
      }
    }
  } catch {
    /* try fresh fix */
  }

  try {
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      GPS_TIMEOUT_MS,
      'GPS timeout',
    );
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? undefined,
      source: 'current',
    };
  } catch {
    try {
      const last = await Location.getLastKnownPositionAsync();
      if (last?.coords) {
        return {
          latitude: last.coords.latitude,
          longitude: last.coords.longitude,
          accuracy: last.coords.accuracy ?? undefined,
          source: 'last_known',
        };
      }
    } catch {
      /* ignore */
    }
    return null;
  }
}

/** Warm GPS while user is on attendance screens (no permission UI). */
export function prefetchAttendanceGps(): void {
  void resolveAttendanceGps();
}
