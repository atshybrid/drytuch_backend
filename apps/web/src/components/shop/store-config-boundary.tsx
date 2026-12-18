'use client';

import { createElement } from 'react';
import { HydrationBoundary, type DehydratedState } from '@tanstack/react-query';

/** Seeds react-query with SSR store config so logo/theme render on first paint. */
export function StoreConfigBoundary({
  state,
  children,
}: {
  state: DehydratedState;
  children: React.ReactNode;
}): React.JSX.Element {
  return createElement(HydrationBoundary, { state }, children) as React.JSX.Element;
}
