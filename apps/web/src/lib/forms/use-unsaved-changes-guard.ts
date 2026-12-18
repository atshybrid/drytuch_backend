'use client';

import { useEffect } from 'react';

export function useUnsavedChangesGuard(enabled: boolean, message = 'You have unsaved changes. Leave anyway?') {
  useEffect(() => {
    if (!enabled) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = message;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [enabled, message]);
}

export function confirmDiscardChanges(enabled: boolean, message?: string) {
  if (!enabled) return true;
  return window.confirm(message ?? 'You have unsaved changes. Discard them?');
}
