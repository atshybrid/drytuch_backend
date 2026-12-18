'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import { cafeApi, getCafeWsUrl } from '@/lib/api/cafe';

const SLUG = 'officecafe';

type TvPayload = {
  tokens: Array<{ tokenNo?: string | null; status?: string }>;
  deliveryQueue?: Array<{
    id: string;
    tokenNo?: string | null;
    customerName?: string | null;
    deliveryStatus: string;
    location?: string | null;
  }>;
};

export default function CafeTvClient() {
  const [live, setLive] = useState<TvPayload>({ tokens: [] });
  const [connected, setConnected] = useState(false);

  const configQ = useQuery({
    queryKey: ['cafe-tv-config', SLUG],
    queryFn: () => cafeApi.publicConfig(SLUG),
  });

  const config = configQ.data as {
    cafeName?: string;
    menu?: Array<{ name: string; items: Array<{ name: string; price: number; isVeg: boolean }> }>;
    slides?: Array<{ title: string }>;
  };

  useEffect(() => {
    let socket: Socket | null = null;
    const url = getCafeWsUrl();
    socket = io(`${url}/cafe-tv`, { transports: ['websocket', 'polling'] });

    socket.on('connect', () => {
      setConnected(true);
      socket?.emit('join', SLUG);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('update', (payload: TvPayload) => setLive(payload));

    return () => {
      socket?.disconnect();
    };
  }, []);

  const tokens = live.tokens ?? [];
  const deliveryQueue = live.deliveryQueue ?? [];

  return (
    <div className="min-h-dvh bg-stone-950 text-white">
      <div className="grid min-h-dvh lg:grid-cols-[1fr_280px]">
        <div className="p-6">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-amber-400">{config?.cafeName ?? 'Office Cafe'}</h1>
            <span
              className={`rounded-full px-2 py-0.5 text-2xs font-medium ${connected ? 'bg-green-600/30 text-green-300' : 'bg-red-600/30 text-red-300'}`}
            >
              {connected ? 'Live' : 'Connecting…'}
            </span>
          </div>
          <p className="mt-1 text-stone-400">Today&apos;s menu · WebSocket TV</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {(config?.menu ?? []).map((cat) => (
              <div key={cat.name} className="rounded-xl bg-stone-900/80 p-4 ring-1 ring-stone-800">
                <h2 className="text-lg font-semibold text-amber-300">{cat.name}</h2>
                <ul className="mt-2 space-y-1 text-sm">
                  {(cat.items ?? []).slice(0, 8).map((item) => (
                    <li key={item.name} className="flex justify-between gap-2">
                      <span>
                        <span
                          className={`mr-1 inline-block h-2 w-2 rounded-full ${item.isVeg ? 'bg-green-500' : 'bg-red-500'}`}
                        />
                        {item.name}
                      </span>
                      <span className="text-amber-200">₹{item.price}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {(config?.slides ?? []).map((s, i) => (
              <span key={i} className="rounded-full bg-amber-700/30 px-4 py-2 text-sm text-amber-100">
                {s.title}
              </span>
            ))}
          </div>
          {deliveryQueue.length > 0 && (
            <div className="mt-8">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-stone-500">
                Office delivery queue
              </h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {deliveryQueue.map((d) => (
                  <div key={d.id} className="rounded-xl bg-stone-900 p-3 ring-1 ring-stone-800">
                    <p className="font-bold text-amber-300">{d.tokenNo ?? '—'}</p>
                    <p className="text-sm">{d.customerName}</p>
                    <p className="text-xs text-stone-400">{d.location}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <aside className="border-l border-stone-800 bg-stone-900 p-4">
          <h2 className="text-center text-sm font-semibold uppercase tracking-widest text-stone-500">
            Now preparing
          </h2>
          <div className="mt-4 space-y-3">
            {tokens.map((t, i) => (
              <div
                key={i}
                className="rounded-2xl bg-amber-600 py-4 text-center text-4xl font-black shadow-lg"
              >
                {t.tokenNo}
              </div>
            ))}
            {tokens.length === 0 && (
              <p className="py-8 text-center text-stone-600">Waiting for orders…</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
