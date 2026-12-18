import { createElement, Suspense, type ReactNode } from 'react';

type Props = { fallback: ReactNode; children: ReactNode };

/** Monorepo may hoist duplicate @types/react (web 19 + RN 18). */
export function SuspenseBoundary({ fallback, children }: Props): React.JSX.Element {
  return createElement(Suspense, { fallback }, children) as React.JSX.Element;
}
