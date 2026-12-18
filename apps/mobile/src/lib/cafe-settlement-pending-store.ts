import * as SecureStore from 'expo-secure-store';

function key(userId: string) {
  return `cafe_settlement_pending_${userId}`;
}

/** Biller closed shift locally — stay on desk until manager approves (survives API lag). */
export async function markLocalSettlementPending(userId: string, shiftDate: string) {
  await SecureStore.setItemAsync(key(userId), shiftDate);
}

export async function readLocalSettlementPending(userId: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key(userId));
  } catch {
    return null;
  }
}

export async function clearLocalSettlementPending(userId: string) {
  try {
    await SecureStore.deleteItemAsync(key(userId));
  } catch {
    /* ignore */
  }
}
