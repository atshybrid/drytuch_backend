import {
  API_URL,
  fetchStoreConfig,
  fetchWorkspacePublicConfig,
  tenantBrandLabel,
  tenantFaviconUrl,
  tenantLetterIconDataUrl,
  workspaceIconUrl,
  type PublicWorkspaceConfig,
} from '@/lib/api/server';

export type TenantIconAsset =
  | { kind: 'bytes'; buffer: ArrayBuffer; contentType: string }
  | { kind: 'svg'; svg: string };

function letterFallback(
  brand: string,
  primaryColor?: string | null,
) {
  const bg = '#0F172A';
  const fg = primaryColor?.trim() || '#F2EEE8';
  const dataUrl = tenantLetterIconDataUrl(brand, fg, bg);
  const svg = decodeURIComponent(dataUrl.replace(/^data:image\/svg\+xml,/, ''));
  return { kind: 'svg' as const, svg };
}

async function loadIconFromPath(
  path: string,
  fallbackBrand: string,
  primaryColor?: string | null,
): Promise<TenantIconAsset> {
  if (path.startsWith('data:image/svg+xml,')) {
    const svg = decodeURIComponent(path.replace(/^data:image\/svg\+xml,/, ''));
    return { kind: 'svg', svg };
  }

  const uploadPath = path.startsWith('/uploads/')
    ? path
    : (() => {
        try {
          const u = new URL(path);
          return u.pathname.startsWith('/uploads/') ? `${u.pathname}${u.search}` : null;
        } catch {
          return null;
        }
      })();

  if (uploadPath) {
    try {
      const res = await fetch(`${API_URL.replace(/\/$/, '')}${uploadPath}`, {
        next: { revalidate: 3600 },
      });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        const contentType = res.headers.get('content-type') || 'image/png';
        return { kind: 'bytes', buffer, contentType };
      }
    } catch {
      /* fall through */
    }
  }

  if (path.startsWith('http://') || path.startsWith('https://')) {
    try {
      const res = await fetch(path, { next: { revalidate: 3600 } });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        const contentType = res.headers.get('content-type') || 'image/png';
        return { kind: 'bytes', buffer, contentType };
      }
    } catch {
      /* fall through */
    }
  }

  return letterFallback(fallbackBrand, primaryColor);
}

function workspaceBrand(ws: PublicWorkspaceConfig | null) {
  return (ws?.propertyName || 'Workspace').trim() || 'Workspace';
}

/** Load tenant favicon/logo bytes for Next.js icon routes (SSR). */
export async function fetchTenantIconAsset(): Promise<TenantIconAsset> {
  const ws = await fetchWorkspacePublicConfig();
  if (ws) {
    const wsPath = workspaceIconUrl(ws);
    if (wsPath) {
      return loadIconFromPath(wsPath, workspaceBrand(ws), ws?.primaryColor);
    }
    return letterFallback(workspaceBrand(ws), ws?.primaryColor);
  }

  let store: Awaited<ReturnType<typeof fetchStoreConfig>> | null = null;
  try {
    store = await fetchStoreConfig();
  } catch {
    store = null;
  }

  const storePath = tenantFaviconUrl(store);
  if (storePath) {
    return loadIconFromPath(storePath, tenantBrandLabel(store), store?.primaryColor);
  }

  if (store) {
    return letterFallback(tenantBrandLabel(store), store.primaryColor);
  }
  return letterFallback('G', '#3B82F6');
}

export function iconResponse(asset: TenantIconAsset): Response {
  if (asset.kind === 'bytes') {
    return new Response(asset.buffer, {
      headers: {
        'Content-Type': asset.contentType,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    });
  }
  return new Response(asset.svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
    },
  });
}
