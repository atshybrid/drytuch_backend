/** Resolve workspace upload paths to absolute URLs for SafeImage. */
export function workspaceMediaUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${normalized}`;
  }
  return normalized;
}
