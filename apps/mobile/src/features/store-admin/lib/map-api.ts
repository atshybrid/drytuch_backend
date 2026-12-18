import type { ArtKind, Order, OrderStatus, PayStatus, Product } from '../data/sample';
import { resolveStoreMediaUrl } from './media-url';

type ApiOrder = Record<string, unknown>;
type ApiProduct = Record<string, unknown>;

const ART_KINDS: ArtKind[] = ['bouquet', 'pot', 'flower', 'jar', 'bottle', 'sack'];

function hashHue(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

function relTime(iso: string | undefined): string {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${Math.max(1, m)}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function pickProductImage(row: ApiProduct): unknown {
  const direct = row.image ?? row.imageUrl ?? row.thumbnail;
  if (direct != null && String(direct).trim()) return direct;
  const images = row.images;
  if (Array.isArray(images) && images.length > 0) return images[0];
  return undefined;
}

export function mapApiProduct(row: ApiProduct, index: number): Product {
  const id = String(row.id ?? index);
  const price = Number(row.price ?? row.salePrice ?? 0);
  const stock = Number(row.stock ?? row.quantityOnHand ?? 0);
  const compareRaw = row.compareAt ?? row.compareAtPrice;
  return {
    id,
    name: String(row.name ?? row.title ?? 'Product'),
    category:
      typeof row.category === 'object' && row.category !== null && 'name' in row.category
        ? String((row.category as { name: string }).name)
        : String(row.categoryName ?? row.category ?? 'General'),
    price,
    compareAt: compareRaw != null ? Number(compareRaw) : undefined,
    stock,
    active: row.active !== false && row.isActive !== false,
    hue: hashHue(id),
    kind: ART_KINDS[index % ART_KINDS.length],
    imageUrl: resolveStoreMediaUrl(pickProductImage(row)),
  };
}

export function mapApiOrder(row: ApiOrder, hideContact = false): Order {
  const methodRaw = String(row.paymentMethod ?? row.paymentMode ?? 'ONLINE').toUpperCase();
  const method = methodRaw.includes('COD') ? 'COD' : 'ONLINE';
  const itemsRaw = (row.items as Array<Record<string, unknown>> | undefined) ?? [];
  const items = itemsRaw.map((it) => ({
    productId: String(it.productId ?? it.id ?? ''),
    qty: Number(it.quantity ?? it.qty ?? 1),
  }));

  return {
    id: String(row.id ?? ''),
    customer: hideContact ? 'Customer' : String(row.customerName ?? row.customer ?? 'Customer'),
    phone: hideContact ? '' : String(row.customerPhone ?? row.phone ?? ''),
    email: hideContact ? '' : String(row.customerEmail ?? row.email ?? ''),
    address: String(row.shippingAddress ?? row.address ?? ''),
    city: String(row.shippingCity ?? row.city ?? ''),
    pincode: String(row.shippingPincode ?? row.pincode ?? ''),
    method,
    paymentStatus: String(row.paymentStatus ?? 'PENDING') as PayStatus,
    status: String(row.status ?? 'PENDING') as OrderStatus,
    items,
    placedAgo: relTime(String(row.createdAt ?? '')),
    awb: row.delhiveryWaybill
      ? String(row.delhiveryWaybill)
      : row.trackingNumber
        ? String(row.trackingNumber)
        : undefined,
    note: row.notes != null ? String(row.notes) : undefined,
  };
}

export function mapApiOrders(rows: unknown[], hideContact = false): Order[] {
  return (rows ?? []).map((r) => mapApiOrder(r as ApiOrder, hideContact));
}

export function mapApiProducts(rows: unknown[]): Product[] {
  return (rows ?? []).map((r, i) => mapApiProduct(r as ApiProduct, i));
}
