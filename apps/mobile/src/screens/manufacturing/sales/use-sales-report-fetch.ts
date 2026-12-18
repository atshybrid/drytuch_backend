import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

export type SalesReportFetchStaleCheck = () => boolean;

/** Refetch when deps change; ignore stale responses; keep list visible while refreshing. */
export function useSalesReportFetch(
  run: (isStale: SalesReportFetchStaleCheck) => Promise<void>,
  deps: readonly unknown[],
) {
  const runRef = useRef(run);
  runRef.current = run;
  const generationRef = useRef(0);
  const didLoadOnceRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    const token = ++generationRef.current;
    const isStale = () => token !== generationRef.current;
    const soft = didLoadOnceRef.current;
    if (soft) setRefreshing(true);
    else setLoading(true);
    try {
      await runRef.current(isStale);
      if (!isStale()) {
        didLoadOnceRef.current = true;
      }
    } finally {
      if (!isStale()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- explicit filter deps from caller
  }, deps);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { loading, refreshing, reload };
}
