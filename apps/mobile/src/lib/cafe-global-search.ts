import type { AuthenticatedUser } from '@gumasta/types';
import { cafeApi } from './api';
import { unwrapData } from './unwrap';
import { formatInr } from './format';
import { canAccess, getPrimaryCafeRole } from './cafe-role-access';
import { canInventoryAccess } from './cafe-inventory-access';
import type { CafeStackParamList } from '../navigation/types';
import { getCafeMoreSections, type CafeMoreEntry } from './cafe-more-sections';
import type { SearchCategoryId } from './cafe-more-control';
import { todayIst } from './cafe-date-ist';

export type SearchResultGroup = {
  id: SearchCategoryId | 'menu' | 'inventory' | 'bills' | 'customers' | 'more';
  title: string;
  items: SearchResultItem[];
};

export type SearchResultItem = {
  id: string;
  title: string;
  subtitle?: string;
  value?: string;
  icon?: string;
  imageUrl?: string;
  route?: keyof CafeStackParamList;
  params?: object;
};

export async function runCafeGlobalSearch(
  user: AuthenticatedUser | null,
  query: string,
): Promise<SearchResultGroup[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];

  const role = getPrimaryCafeRole(user);
  const groups: SearchResultGroup[] = [];

  if (role !== 'CAFE_KITCHEN' && role !== 'CAFE_COUNTER' && canAccess(user, 'route.CafeMenuAdmin')) {
    try {
      const res = await cafeApi.menuManage();
      const data = unwrapData<{ categories?: Array<{ name: string; items?: Array<Record<string, unknown>> }> }>(
        res.data,
      );
      const menuItems: SearchResultItem[] = [];
      for (const cat of data.categories ?? []) {
        for (const it of cat.items ?? []) {
          const name = String(it.name ?? '');
          if (!name.toLowerCase().includes(q) && !cat.name.toLowerCase().includes(q)) continue;
          menuItems.push({
            id: `menu-${it.id}`,
            title: name,
            subtitle: cat.name,
            value: formatInr(Number(it.price ?? 0)),
            imageUrl: it.imageUrl ? String(it.imageUrl) : undefined,
            route: 'CafeMenuAdmin',
          });
        }
      }
      if (menuItems.length) groups.push({ id: 'menu', title: 'Menu', items: menuItems.slice(0, 5) });
    } catch {
      /* skip */
    }
  }

  const canSearchInventory =
    role !== 'CAFE_COUNTER' &&
    (canAccess(user, 'route.CafeInventoryAdmin') || canInventoryAccess(user, 'inventory.consume'));
  if (canSearchInventory) {
    try {
      const res = await cafeApi.listMaterials();
      const data = unwrapData<{ materials?: Array<Record<string, unknown>> }>(res.data);
      const inv: SearchResultItem[] = [];
      for (const m of data.materials ?? []) {
        const name = String(m.name ?? '');
        if (!name.toLowerCase().includes(q)) continue;
        const stock = Number(m.currentStock ?? 0);
        const reorder = Number(m.reorderLevel ?? 0);
        const low = stock <= 0 ? 'Out of stock' : stock <= reorder ? 'Low stock' : undefined;
        const id = String(m.id ?? '');
        inv.push({
          id: `inv-${id}`,
          title: name,
          subtitle: low,
          value: `${stock} ${String(m.unit ?? '')}`.trim(),
          icon: 'package-variant',
          route:
            role === 'CAFE_KITCHEN'
              ? undefined
              : canAccess(user, 'route.CafeInventoryAdmin')
                ? 'CafeInventoryMaterialDetail'
                : undefined,
          params: id ? { materialId: id } : undefined,
        });
      }
      if (inv.length) groups.push({ id: 'inventory', title: 'Inventory', items: inv.slice(0, 8) });
    } catch {
      /* skip */
    }
  }

  if (canAccess(user, 'route.CafeBills') || (role === 'CAFE_COUNTER' && canAccess(user, 'tab.bill'))) {
    try {
      const d = todayIst();
      const res = await cafeApi.listBills(d, d);
      const data = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data);
      const bills: SearchResultItem[] = [];
      for (const b of data.bills ?? []) {
        const no = String(b.billNo ?? b.id ?? '');
        if (!no.toLowerCase().includes(q) && !String(b.customerName ?? '').toLowerCase().includes(q)) continue;
        bills.push({
          id: `bill-${b.id}`,
          title: `#${no}`,
          subtitle: `${String(b.paymentMethod ?? 'Cash')} · ${String(b.createdAt ?? '').slice(0, 10)}`,
          value: formatInr(Number(b.total ?? 0)),
          icon: 'receipt',
          route: 'CafeBillDetail',
          params: { billId: String(b.id) },
        });
      }
      if (bills.length) groups.push({ id: 'bills', title: 'Bills', items: bills.slice(0, 5) });
    } catch {
      /* skip */
    }
  }

  if (canAccess(user, 'route.CafeCustomers')) {
    try {
      const res = await cafeApi.customers();
      const data = unwrapData<{ customers?: Array<Record<string, unknown>> }>(res.data);
      const cust: SearchResultItem[] = [];
      for (const c of data.customers ?? []) {
        const name = String(c.name ?? c.fullName ?? '');
        const mobile = String(c.mobile ?? '');
        if (!name.toLowerCase().includes(q) && !mobile.includes(q)) continue;
        cust.push({
          id: `cust-${c.id}`,
          title: name || mobile,
          subtitle: mobile ? `${mobile.slice(0, 5)}… · passes` : undefined,
          icon: 'account',
          route: 'CafeCustomerDetail',
          params: { customerId: String(c.id) },
        });
      }
      if (cust.length) groups.push({ id: 'customers', title: 'Customers', items: cust.slice(0, 5) });
    } catch {
      /* skip */
    }
  }

  const moreMatches: SearchResultItem[] = [];
  for (const section of getCafeMoreSections(user)) {
    for (const item of section.items) {
      if (
        item.title.toLowerCase().includes(q) ||
        (item.subtitle ?? '').toLowerCase().includes(q)
      ) {
        moreMatches.push({
          id: `more-${item.key}`,
          title: item.title,
          subtitle: item.subtitle,
          icon: item.icon,
          route: item.passSale ? 'CafePassSale' : item.route,
        });
      }
    }
  }
  if (moreMatches.length) {
    groups.push({ id: 'more', title: 'More', items: moreMatches.slice(0, 6) });
  }

  return groups;
}

export function filterSearchGroups(
  groups: SearchResultGroup[],
  category: SearchCategoryId,
): SearchResultGroup[] {
  if (category === 'all') return groups;
  return groups.filter((g) => g.id === category);
}
