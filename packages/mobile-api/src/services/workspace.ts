import { ApiClient } from '../client';

/** Office & Workspace rent vertical — /workspace/* */
export class WorkspaceApi {
  constructor(private readonly client: ApiClient) {}

  dashboard() {
    return this.client.request<{
      stats?: {
        buildings?: number;
        units?: number;
        vacantUnits?: number;
        occupiedUnits?: number;
        activeLeases?: number;
        lessees?: number;
        pendingCollection?: number;
        overdueInvoices?: number;
      };
    }>('/workspace/dashboard');
  }

  units() {
    return this.client.request<{ units?: unknown[] }>('/workspace/units');
  }

  leases(status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.client.request<{ leases?: unknown[] }>(`/workspace/leases${q}`);
  }

  invoices(opts?: { billingMonth?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (opts?.billingMonth) qs.set('billingMonth', opts.billingMonth);
    if (opts?.status) qs.set('status', opts.status);
    const q = qs.toString();
    return this.client.request<{ invoices?: unknown[] }>(
      `/workspace/billing/invoices${q ? `?${q}` : ''}`,
    );
  }

  billingAlerts() {
    return this.client.request<Record<string, unknown>>('/workspace/billing/alerts');
  }
}
