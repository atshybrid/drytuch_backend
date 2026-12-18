// SAMPLE DATA ONLY — used when app.json extra.useSampleData is true or the API is unreachable.
import type { StorePreset } from '../theme/presets';

export type PayStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'FAILED' | 'REFUNDED';
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type ArtKind = 'bouquet' | 'pot' | 'flower' | 'jar' | 'bottle' | 'sack';

export type Product = {
  id: string; name: string; category: string; price: number; compareAt?: number;
  stock: number; active: boolean; hue: number; kind: ArtKind; imageUrl?: string;
};

export type OrderItem = { productId: string; qty: number };

export type Order = {
  id: string; customer: string; phone: string; email: string; address: string; city: string; pincode: string;
  method: 'COD' | 'ONLINE'; paymentStatus: PayStatus; status: OrderStatus;
  items: OrderItem[]; placedAgo: string; awb?: string; note?: string;
};

export const CATALOG: Record<StorePreset['key'], Product[]> = {
  'home-decor': [
    { id: 'n1', name: 'Cascading Rose Bouquet', category: 'Bouquets', price: 2999, compareAt: 3499, stock: 24, active: true, hue: 348, kind: 'bouquet' },
    { id: 'n2', name: 'Pastel Mini Flower Pot', category: 'Flower pots', price: 499, compareAt: 649, stock: 3, active: true, hue: 290, kind: 'pot' },
    { id: 'n3', name: 'Mixed Flower Bouquet', category: 'Bouquets', price: 999, compareAt: 1299, stock: 17, active: true, hue: 20, kind: 'bouquet' },
    { id: 'n4', name: 'Red & Pink Rose Bouquet', category: 'Bouquets', price: 1499, compareAt: 1799, stock: 9, active: true, hue: 355, kind: 'bouquet' },
    { id: 'n5', name: 'Sunflower & Lily Pot', category: 'Flower pots', price: 499, compareAt: 599, stock: 2, active: true, hue: 45, kind: 'pot' },
    { id: 'n6', name: 'Tulip Desk Vase', category: 'Table décor', price: 799, stock: 31, active: true, hue: 330, kind: 'flower' },
    { id: 'n7', name: 'Custom Name Hoop', category: 'Custom orders', price: 1199, stock: 0, active: false, hue: 200, kind: 'flower' },
    { id: 'n8', name: 'Lavender Keychain Set', category: 'Gifts', price: 349, compareAt: 449, stock: 56, active: true, hue: 265, kind: 'flower' },
  ],
  'farm-mill': [
    { id: 'a1', name: 'Guntur Red Chilli Powder 500g', category: 'Spices', price: 189, compareAt: 220, stock: 42, active: true, hue: 8, kind: 'jar' },
    { id: 'a2', name: 'Foxtail Millet 1kg', category: 'Millets', price: 149, stock: 4, active: true, hue: 42, kind: 'sack' },
    { id: 'a3', name: 'Cold-pressed Groundnut Oil 1L', category: 'Oils', price: 329, compareAt: 380, stock: 18, active: true, hue: 48, kind: 'bottle' },
    { id: 'a4', name: 'Turmeric Powder 250g', category: 'Spices', price: 119, stock: 60, active: true, hue: 40, kind: 'jar' },
    { id: 'a5', name: 'Little Millet 1kg', category: 'Millets', price: 159, stock: 2, active: true, hue: 32, kind: 'sack' },
    { id: 'a6', name: 'Wood-pressed Sesame Oil 1L', category: 'Oils', price: 389, compareAt: 440, stock: 11, active: true, hue: 28, kind: 'bottle' },
  ],
  hexbee: [
    { id: 'h1', name: 'Raw Forest Honey 500g', category: 'Honey', price: 549, compareAt: 649, stock: 22, active: true, hue: 36, kind: 'jar' },
    { id: 'h2', name: 'A2 Bilona Cow Ghee 500ml', category: 'Ghee', price: 899, compareAt: 999, stock: 5, active: true, hue: 46, kind: 'jar' },
    { id: 'h3', name: 'Multiflora Honey 1kg', category: 'Honey', price: 799, stock: 30, active: true, hue: 30, kind: 'jar' },
    { id: 'h4', name: 'Moringa Honey 250g', category: 'Honey', price: 349, stock: 3, active: true, hue: 70, kind: 'jar' },
    { id: 'h5', name: 'Cold-pressed Coconut Oil 1L', category: 'Oils', price: 449, compareAt: 520, stock: 14, active: true, hue: 52, kind: 'bottle' },
    { id: 'h6', name: 'Honeycomb Chunk 300g', category: 'Honey', price: 649, stock: 0, active: false, hue: 38, kind: 'jar' },
  ],
};

/** Order items reference catalog positions so the same orders work for every store theme. */
type Seed = [string, string, string, string, string, Order['method'], PayStatus, OrderStatus, [number, number][], string, Partial<Order>?];
const SEED: Seed[] = [
  ['DT-ENVRU-J97F', 'Mukta Vanjare', 'Pune', '411038', '98220 41187', 'COD', 'PARTIAL', 'CONFIRMED', [[2, 1]], '14m', { address: 'Flat 12, Sai Residency, Kothrud', note: 'Gift wrap, add a card that says “Happy anniversary”.' }],
  ['DT-SX9RE-4P67', 'Piyush Singh', 'Lucknow', '226010', '90056 22814', 'COD', 'PENDING', 'CONFIRMED', [[1, 1], [7, 1]], '38m'],
  ['DT-SAOKX-4C7P', 'Shoyab Khatri', 'Jaipur', '302017', '94141 77309', 'ONLINE', 'PAID', 'PENDING', [[2, 1]], '1h'],
  ['DT-XA9R0-BK50', 'Aakash Yadav', 'Indore', '452010', '98270 13466', 'COD', 'PARTIAL', 'PROCESSING', [[3, 1]], '3h'],
  ['DT-DUW91-CJFB', 'Aakash Yadav', 'Indore', '452010', '98270 13466', 'ONLINE', 'PAID', 'SHIPPED', [[0, 1]], '1d', { awb: '1490 2281 7703' }],
  ['DT-YOR15-YA6P', 'Nisha Reddy', 'Hyderabad', '500032', '99086 55120', 'COD', 'PENDING', 'CONFIRMED', [[4, 2]], '1d'],
  ['DT-P0OIU-9MNB', 'Sneha Rao', 'Visakhapatnam', '530017', '81211 40972', 'ONLINE', 'PAID', 'CONFIRMED', [[5, 1], [7, 1]], '1d'],
  ['DT-Q1WER-5TYU', 'Ramesh Goud', 'Hyderabad', '500072', '70325 88106', 'COD', 'PARTIAL', 'SHIPPED', [[2, 1], [1, 1]], '2d', { awb: '1490 2281 6450' }],
  ['DT-K2LMN-8QWE', 'Lavanya K', 'Bengaluru', '560034', '99000 21458', 'ONLINE', 'PAID', 'DELIVERED', [[0, 1]], '4d'],
  ['DT-H7TRE-3ZXC', 'Farhan Ali', 'Chennai', '600040', '98410 66231', 'COD', 'PARTIAL', 'DELIVERED', [[3, 1]], '5d', { awb: '1490 2280 9912' }],
  ['DT-BUFEU-TQGS', 'Rachana Reddy', 'Warangal', '506002', '94404 30518', 'ONLINE', 'FAILED', 'CANCELLED', [[2, 1]], '6d'],
  ['DT-BTG5T-OSWK', 'Sumit Patil', 'Nagpur', '440010', '97653 12087', 'COD', 'PENDING', 'CANCELLED', [[6, 1]], '6d'],
];

export function sampleOrders(products: Product[]): Order[] {
  return SEED.map(([id, customer, city, pincode, phone, method, paymentStatus, status, items, placedAgo, extra]) => ({
    id, customer, city, pincode, phone, method, paymentStatus, status, placedAgo,
    email: `${customer.split(' ')[0].toLowerCase()}.${city.slice(0, 3).toLowerCase()}@gmail.com`,
    address: extra?.address ?? 'H.No 4-12, Main Road',
    items: items.map(([i, qty]) => ({ productId: products[i % products.length].id, qty })),
    awb: extra?.awb, note: extra?.note,
  }));
}

export const PICKUPS = [
  { key: 'gachi', name: 'Gachibowli studio', sub: 'Default · 500032' },
  { key: 'kphb', name: 'Kukatpally workshop', sub: '500072' },
];

export const WEEK_SALES = [3120, 4810, 2240, 5630, 4100, 7310, 6284];

export const COUPONS = [
  { code: 'NISH10', value: '10%', unit: 'off', detail: 'Min cart ₹999 · ends 30 Nov', used: 42, limit: 200, active: true },
  { code: 'FESTIVE150', value: '₹150', unit: 'flat', detail: 'Min cart ₹1,499 · ends 15 Nov', used: 18, limit: 100, active: true },
  { code: 'FIRSTBUY', value: '15%', unit: 'first', detail: 'First order only · no expiry', used: 61, limit: 0, active: true },
  { code: 'DIWALI20', value: '20%', unit: 'off', detail: 'Ended 25 Oct', used: 120, limit: 120, active: false },
];

export const GST_BASE = { taxable: 71820, tax: 8500, igst: 6100, cgstSgst: 2400, invoices: 64,
  rates: [{ rate: '5%', taxable: 12400, tax: 620 }, { rate: '12%', taxable: 46920, tax: 5630 }, { rate: '18%', taxable: 12500, tax: 2250 }] };
export const GST_PERIODS = [
  { key: 'nov', label: 'Nov 2026', factor: 1 }, { key: 'oct', label: 'Oct 2026', factor: 1.42 },
  { key: 'q2', label: 'Jul–Sep', factor: 3.9 }, { key: 'fy', label: 'FY 26–27', factor: 7.6 },
];
