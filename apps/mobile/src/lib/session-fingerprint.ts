import type { AuthenticatedUser } from '@gumasta/types';

/** Stable key for remounting navigators when server-side roles/permissions change. */
export function sessionFingerprint(user: AuthenticatedUser | null): string {
  if (!user) return 'anon';
  const perms = [...(user.permissions ?? [])].sort().join('\u0001');
  const roles = [...(user.roles ?? [])]
    .map((r) => r.code)
    .sort()
    .join('\u0001');
  return `${user.id}|${roles}|${perms}`;
}
