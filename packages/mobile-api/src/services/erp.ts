import { ApiClient } from '../client';

/** Distributor / Trader / Agri / Hardware tenant field APIs */
export class ErpApi {
  constructor(private readonly client: ApiClient) {}

  stockSummary() {
    return this.client.request<{
      totalSkus?: number;
      totalQty?: number;
      lowStockCount?: number;
      branches?: Array<{ branchName: string; totalQty: number }>;
    }>('/inventory/stock/summary');
  }

  catalogItems(params?: { page?: number; limit?: number; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit ?? 50));
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return this.client.request<{ data?: unknown[]; items?: unknown[] }>(
      `/tenant-catalog/items${q ? `?${q}` : ''}`,
    );
  }

  partners(params?: { search?: string; type?: string; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.type) qs.set('type', params.type);
    if (params?.limit) qs.set('limit', String(params.limit ?? 30));
    const q = qs.toString();
    return this.client.request<{ data?: unknown[] }>(`/partners${q ? `?${q}` : ''}`);
  }

  fastMovers(limit = 20) {
    return this.client.request<{ items?: unknown[]; data?: unknown[] }>(
      `/sales/fast-movers?limit=${limit}&days=30`,
    );
  }
}
