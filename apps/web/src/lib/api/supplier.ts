import { api } from './client';
import { getSupplierToken, setSupplierToken, clearSupplierToken } from './supplier-auth';

export { getSupplierToken, setSupplierToken, clearSupplierToken };

function t() {
  return getSupplierToken();
}

export const supplierApi = {
  login: (mobile: string, mpin: string) =>
    api.post<{
      token: string;
      supplier: { id: string; name: string; phone: string };
    }>('/api/supplier/auth/login', { mobile, mpin }),

  orders: () =>
    api.get<{
      orders: Array<{
        id: string;
        orderNumber: string;
        status: string;
        paymentStatus: string;
        customerName: string;
        customerPhone: string;
        total: number;
        createdAt: string;
        shipTo: string;
        supplierLines: Array<{
          name: string;
          quantity: number;
          sellPrice: number;
          supplierPrice: number | null;
          lineTotal: number;
        }>;
        supplierTotal: number;
      }>;
    }>('/api/supplier/orders', t()),

  me: () =>
    api.get<{ supplier: { supplierId: string; tenantId: string; mobile: string } }>(
      '/api/supplier/me',
      t(),
    ),
};
