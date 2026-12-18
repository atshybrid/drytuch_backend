import { ApiClient } from '../client';

/** Spa & Salon vertical — /salon/* */
export class SalonApi {
  constructor(private readonly client: ApiClient) {}

  dashboard() {
    return this.client.request<{
      stats?: {
        todayAppointments?: number;
        upcoming?: number;
        clients?: number;
        services?: number;
        staff?: number;
        todayRevenue?: number;
        monthRevenue?: number;
      };
      todayBoard?: unknown[];
      recentInvoices?: unknown[];
    }>('/salon/dashboard');
  }

  services() {
    return this.client.request<{ services?: unknown[] }>('/salon/services');
  }

  appointments(params?: { from?: string; to?: string }) {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const q = qs.toString();
    return this.client.request<{ appointments?: unknown[] }>(
      `/salon/appointments${q ? `?${q}` : ''}`,
    );
  }

  clients(search?: string) {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return this.client.request<{ clients?: unknown[] }>(`/salon/clients${q}`);
  }

  invoices() {
    return this.client.request<{ invoices?: unknown[] }>('/salon/invoices');
  }

  insights() {
    return this.client.request<{
      newClients?: number;
      topServices?: Array<{ name: string; revenue: number; qty: number }>;
      staffPerformance?: Array<{ name: string; revenue: number }>;
    }>('/salon/insights');
  }
}
