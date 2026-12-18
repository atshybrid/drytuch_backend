import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../lib/auth-context';

const MIN_INTERVAL_MS = 30_000;

/** Refetch profile when app returns to foreground so role/permission UI matches the server. */
export function SessionSync() {
  const { isAuthenticated, refreshProfile } = useAuth();
  const lastSyncAt = useRef(0);
  const syncing = useRef(false);

  const syncSession = useCallback(async () => {
    if (!isAuthenticated || syncing.current) return;
    const now = Date.now();
    if (now - lastSyncAt.current < MIN_INTERVAL_MS) return;
    syncing.current = true;
    lastSyncAt.current = now;
    try {
      await refreshProfile();
    } catch {
      /* offline / expired — auth layer handles 401 */
    } finally {
      syncing.current = false;
    }
  }, [isAuthenticated, refreshProfile]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncSession();
    });
    return () => sub.remove();
  }, [syncSession]);

  useEffect(() => {
    if (isAuthenticated) void syncSession();
  }, [isAuthenticated, syncSession]);

  return null;
}
