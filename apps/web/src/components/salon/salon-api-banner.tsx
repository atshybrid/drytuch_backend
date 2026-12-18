'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/client';
import { getApiUrl } from '@/lib/api/config';

export function SalonApiBanner() {
  const { isError, error, isLoading, isFetching } = useQuery({
    queryKey: ['salon-api-health'],
    queryFn: async () => {
      const res = await fetch(`${getApiUrl()}/api/v1/health/live`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('application/json')) {
        throw new ApiError(
          res.status,
          'Port 3000 is not Nest API — stop other process and run: pnpm --filter @gumasta/api dev',
        );
      }
      const json = await res.json();
      if (!res.ok || json?.success === false) {
        throw new ApiError(res.status, json?.message ?? 'API unhealthy');
      }
      return json;
    },
    retry: false,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  if (isLoading || isFetching || !isError) return null;

  const message =
    error instanceof ApiError
      ? error.message
      : 'API offline — run Nest on port 3000, web on 3100';

  return (
    <div
      role="alert"
      className="mb-4 rounded-2xl border border-[#A33B3B]/25 bg-[#A33B3B]/10 px-4 py-3 text-sm text-[#7a2a2a]"
    >
      <p className="font-semibold">Backend not connected</p>
      <p className="mt-1 text-[#5C6B63]">{message}</p>
      <pre className="mt-2 overflow-x-auto rounded-lg bg-black/5 p-2 text-xs text-[#1A2420]">
        {`# Terminal 1\npnpm --filter @gumasta/api dev\n\n# Terminal 2\npnpm dev:web`}
      </pre>
    </div>
  );
}
