import { fetchTenantIconAsset, iconResponse } from '@/lib/tenant-icon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Tenant favicon on custom domains (shop, admin, checkout). */
export async function GET() {
  const asset = await fetchTenantIconAsset();
  return iconResponse(asset);
}
