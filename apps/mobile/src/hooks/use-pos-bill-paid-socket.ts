import { useEffect, useRef } from 'react';
import { API_ORIGIN } from '../config';
import { io, type VoiceIoSocket } from '../lib/socket-io-client.mobile';

export type PosBillPaidEvent = {
  billId: string;
  amount?: number;
  utr?: string;
};

/**
 * Listens on namespace /pos for `bill:paid` after emitting `join` { billId }.
 */
export function usePosBillPaidSocket(
  billId: string | null | undefined,
  onPaid: (payload: PosBillPaidEvent) => void,
) {
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;

  useEffect(() => {
    const id = billId?.trim();
    if (!id) return;

    let socket: VoiceIoSocket | null = null;
    try {
      socket = io(`${API_ORIGIN}/pos`, {
        transports: ['websocket', 'polling'],
        path: '/socket.io',
        reconnection: true,
        reconnectionAttempts: 8,
      });
    } catch {
      return;
    }

    const handlePaid = (payload: PosBillPaidEvent) => {
      if (!payload || String(payload.billId) !== id) return;
      onPaidRef.current(payload);
    };

    socket.on('connect', () => {
      socket?.emit('join', { billId: id });
    });
    socket.on('bill:paid', handlePaid);

    return () => {
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, [billId]);
}
