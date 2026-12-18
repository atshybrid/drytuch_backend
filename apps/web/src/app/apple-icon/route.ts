import { fetchTenantIconAsset, iconResponse } from '@/lib/tenant-icon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const asset = await fetchTenantIconAsset();
  return iconResponse(asset);
}
