import { FREE_SHIPPING_MIN, SHIPPING_FEE } from '../storefront.constants';

/** Same-origin `/uploads/...` for shop — avoids cross-host + enables Traefik cache. */
export function normalizeMediaUrl(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  let trimmed = url.trim();
  try {
    const u = new URL(trimmed);
    if (u.pathname.startsWith('/uploads/')) {
      trimmed = `${u.pathname}${u.search}`;
    }
  } catch {
    if (!trimmed.startsWith('/uploads/')) return trimmed;
  }
  // After bulk WebP migration, stale DB rows may still end in .png
  if (trimmed.startsWith('/uploads/') && trimmed.endsWith('.png')) {
    return `${trimmed.slice(0, -4)}.webp`;
  }
  return trimmed;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

/** Remove lone UTF-16 surrogates — Prisma rejects them as invalid JSON strings. */
export function sanitizePrismaText(
  input: string | null | undefined,
): string | undefined {
  if (input == null) return undefined;
  // Drop only lone surrogate halves. The look-behind must come before the low half,
  // otherwise it checks the low half itself and strips the second half of every emoji.
  const cleaned = input.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '',
  );
  return cleaned;
}

/** Truncate by Unicode code points (safe for emoji in meta fields). */
export function truncatePrismaText(input: string, maxChars: number): string {
  const chars = Array.from(sanitizePrismaText(input) ?? input);
  if (chars.length <= maxChars) return chars.join('');
  return chars.slice(0, maxChars).join('');
}

/** Remove markdown bold/italic markers (** __) that AI copy sometimes leaves in names and SEO text. */
export function stripMarkdownMarks(input: string): string {
  return input.replace(/\*\*|__/g, '').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Plain text for Google Shopping / Meta catalog: no markdown marks and no emoji or pictographs
 * (Google rejects "gimmicky" symbols in titles). Cut by code points so nothing is split.
 */
export function feedText(input: string | null | undefined, maxChars: number): string {
  const plain = stripMarkdownMarks(sanitizePrismaText(input ?? '') ?? '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
  return truncatePrismaText(plain, maxChars).trim();
}

export function sanitizeJsonStringList(
  items: string[] | null | undefined,
): string[] {
  if (!items?.length) return [];
  return items
    .map((s) => sanitizePrismaText(s))
    .filter((s): s is string => Boolean(s?.trim()));
}

export function generateOrderNumber(): string {
  const part1 = Date.now().toString(36).toUpperCase().slice(-5);
  const part2 = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `DT-${part1}-${part2}`;
}

export function calculateShippingFee(
  subtotal: number,
  freeShippingMin = FREE_SHIPPING_MIN,
  shippingFee = SHIPPING_FEE,
): number {
  return subtotal >= Number(freeShippingMin) ? 0 : Number(shippingFee);
}

export function mapProduct(p: {
  id: string;
  name: string;
  slug: string;
  sku?: string | null;
  description: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  seoKeywords?: unknown;
  brand?: string | null;
  gtin?: string | null;
  mpn?: string | null;
  googleProductCategory?: string | null;
  price: unknown;
  compareAt: unknown;
  weight: unknown;
  unit: string | null;
  lengthCm?: unknown;
  widthCm?: unknown;
  heightCm?: unknown;
  stock: number;
  image: string | null;
  images?: unknown;
  video?: string | null;
  tags?: unknown;
  featured: boolean;
  active: boolean;
  categoryId?: string;
  tenantProductId?: string | null;
  tenantProductVariantId?: string | null;
  sortOrder?: number;
  category: { id?: string; name: string; slug: string };
  customOrderConfig?: unknown;
  costPrice?: unknown;
  fulfillmentType?: string;
  supplierId?: string | null;
  supplier?: { id: string; name: string } | null;
}) {
  const price = Number(p.price);
  const compareAt = p.compareAt != null ? Number(p.compareAt) : null;
  const weight = p.weight != null ? Number(p.weight) : null;
  const keywords = Array.isArray(p.seoKeywords)
    ? (p.seoKeywords as string[])
    : [];
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku ?? null,
    description: p.description,
    metaTitle: p.metaTitle ?? null,
    metaDescription: p.metaDescription ?? null,
    seoKeywords: keywords,
    brand: p.brand ?? null,
    gtin: p.gtin ?? null,
    mpn: p.mpn ?? null,
    googleProductCategory: p.googleProductCategory ?? null,
    price: Number.isFinite(price) ? price : 0,
    compareAt: compareAt != null && Number.isFinite(compareAt) ? compareAt : null,
    weight: weight != null && Number.isFinite(weight) ? weight : null,
    unit: p.unit,
    lengthCm:
      p.lengthCm != null && Number.isFinite(Number(p.lengthCm))
        ? Number(p.lengthCm)
        : null,
    widthCm:
      p.widthCm != null && Number.isFinite(Number(p.widthCm))
        ? Number(p.widthCm)
        : null,
    heightCm:
      p.heightCm != null && Number.isFinite(Number(p.heightCm))
        ? Number(p.heightCm)
        : null,
    stock: Number(p.stock) || 0,
    image: normalizeMediaUrl(p.image),
    images: Array.isArray(p.images)
      ? (p.images as string[])
          .map((u) => normalizeMediaUrl(u))
          .filter((u): u is string => Boolean(u))
      : [],
    video: normalizeMediaUrl(p.video),
    tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
    featured: Boolean(p.featured),
    active: Boolean(p.active),
    sortOrder: Number(p.sortOrder) || 0,
    categoryId: p.categoryId ?? p.category?.id ?? null,
    tenantProductId: p.tenantProductId ?? null,
    tenantProductVariantId: p.tenantProductVariantId ?? null,
    customOrderConfig:
      p.customOrderConfig && typeof p.customOrderConfig === 'object'
        ? (p.customOrderConfig as Record<string, unknown>)
        : null,
    costPrice:
      p.costPrice != null && Number.isFinite(Number(p.costPrice))
        ? Number(p.costPrice)
        : null,
    fulfillmentType: p.fulfillmentType ?? 'INVENTORY',
    supplierId: p.supplierId ?? null,
    supplier:
      p.supplier && typeof p.supplier === 'object'
        ? { id: p.supplier.id, name: p.supplier.name }
        : null,
    category: { name: p.category.name, slug: p.category.slug },
  };
}

export function maskSecret(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.length <= 8) return '****';
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}

/**
 * COD checkout must pay online first:
 * - Paid shipping → prepay = delivery charge
 * - Free delivery → prepay = 5% of net COD order total (incl. handling), min ₹1
 */
export function computeCodPrepayRequired(
  shippingFee: number,
  codOrderTotal: number,
): number {
  const ship = Math.max(0, Number(shippingFee) || 0);
  const net = Math.max(0, Number(codOrderTotal) || 0);
  if (ship > 0) {
    return Math.round(ship * 100) / 100;
  }
  const pct = Math.round(net * 0.05 * 100) / 100;
  return Math.max(1, pct);
}

export function codBalanceDue(order: {
  total: unknown;
  codPrepaidAmount?: unknown;
  paymentStatus?: string;
  paymentMethod?: string | null;
}): number {
  if (order.paymentStatus === 'PAID' || order.paymentStatus === 'REFUNDED') return 0;
  if (order.paymentMethod && order.paymentMethod !== 'COD') return 0;
  const total = Number(order.total) || 0;
  const prepaid = Number(order.codPrepaidAmount ?? 0) || 0;
  return Math.max(0, Math.round((total - prepaid) * 100) / 100);
}

export function computePaymentAdjustedTotal(
  baseTotal: number,
  paymentMethod: 'ONLINE' | 'COD',
  codHandlingCharge: number,
  prepaidDiscount: number,
): {
  codSurcharge: number;
  prepaidDiscountAmount: number;
  total: number;
} {
  const codSurcharge =
    paymentMethod === 'COD' ? Math.max(0, Number(codHandlingCharge) || 0) : 0;
  const prepaidDiscountAmount =
    paymentMethod === 'ONLINE' ? Math.max(0, Number(prepaidDiscount) || 0) : 0;
  const total = Math.max(
    0,
    Math.round((baseTotal + codSurcharge - prepaidDiscountAmount) * 100) / 100,
  );
  return { codSurcharge, prepaidDiscountAmount, total };
}

export type PaymentDisplay = {
  mode: 'RAZORPAY_ONLINE' | 'COD';
  modeLabel: string;
  statusLabel: string;
  statusTone: 'ok' | 'warn' | 'bad' | 'muted';
  canShip: boolean;
};

const SHIP_OK_STATUSES = new Set(['CONFIRMED', 'PROCESSING', 'SHIPPED']);

/** Matches Delhivery shipOrder / fulfill gates (paid, COD prepay, or legacy COD). */
export function canManifestDelhivery(
  order: {
    paymentStatus: string;
    paymentMethod?: string | null;
    status?: string;
    codPrepayRequired?: unknown;
  },
  codEnabled = true,
): boolean {
  const status = order.status ?? 'PENDING';
  if (order.paymentStatus === 'PAID') return SHIP_OK_STATUSES.has(status);
  const isCod = order.paymentMethod === 'COD';
  if (!codEnabled || !isCod) return false;
  const codLegacy =
    order.paymentStatus === 'PENDING' &&
    Number(order.codPrepayRequired ?? 0) === 0 &&
    SHIP_OK_STATUSES.has(status);
  const codPrepayReceived =
    order.paymentStatus === 'PARTIAL' && SHIP_OK_STATUSES.has(status);
  return codLegacy || codPrepayReceived;
}

export function derivePaymentDisplay(order: {
  paymentStatus: string;
  paymentMethod?: string | null;
  status?: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  codPrepaidAmount?: unknown;
  codPrepayRequired?: unknown;
}): PaymentDisplay {
  const isCod = order.paymentMethod === 'COD';
  const mode = isCod ? 'COD' : 'RAZORPAY_ONLINE';
  const modeLabel = isCod
    ? 'COD — small prepay online, balance cash on delivery'
    : 'Razorpay · UPI / Card / GPay / PhonePe / Paytm';

  let statusLabel = order.paymentStatus;
  let statusTone: PaymentDisplay['statusTone'] = 'muted';

  switch (order.paymentStatus) {
    case 'PAID':
      statusLabel = isCod
        ? 'COD fully collected'
        : 'Payment received — money captured';
      statusTone = 'ok';
      break;
    case 'PARTIAL':
      statusLabel = isCod
        ? 'COD prepay received — balance due on delivery'
        : 'Partial payment received';
      statusTone = 'ok';
      break;
    case 'PENDING':
      statusLabel = isCod
        ? 'Awaiting COD prepay online (delivery fee or 5%)'
        : order.razorpayOrderId
          ? 'Checkout opened — customer did not pay yet'
          : 'Awaiting Razorpay checkout';
      statusTone = isCod ? 'warn' : 'warn';
      break;
    case 'FAILED':
      statusLabel = 'Payment failed or cancelled';
      statusTone = 'bad';
      break;
    case 'REFUNDED':
      statusLabel = 'Refunded to customer';
      statusTone = 'muted';
      break;
    default:
      break;
  }

  return {
    mode,
    modeLabel,
    statusLabel,
    statusTone,
    canShip: canManifestDelhivery(order, true),
  };
}

export function mapOrder(order: {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  subtotal: unknown;
  shippingFee: unknown;
  discountAmount?: unknown;
  codHandlingCharge?: unknown;
  prepaidDiscountAmount?: unknown;
  codPrepayRequired?: unknown;
  codPrepaidAmount?: unknown;
  total: unknown;
  taxableAmount?: unknown;
  cgstAmount?: unknown;
  sgstAmount?: unknown;
  igstAmount?: unknown;
  gstPercent?: unknown;
  couponCode?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  delhiveryWaybill?: string | null;
  delhiveryStatus?: string | null;
  packageWeightKg?: unknown;
  packageLengthCm?: unknown;
  packageWidthCm?: unknown;
  packageHeightCm?: unknown;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
  cashfreeOrderId?: string | null;
  cashfreePaymentId?: string | null;
  notes?: string | null;
  deliveryMethod?: string | null;
  courierProvider?: string | null;
  courierOrderId?: string | null;
  courierStatus?: string | null;
  courierMeta?: unknown;
  cancelReason?: string | null;
  createdAt: Date;
  updatedAt?: Date;
  items: Array<{
    id?: string;
    productId?: string;
    name: string;
    price: unknown;
    quantity: number;
    image: string | null;
    product?: { sku: string | null; slug: string | null; unit: string | null } | null;
  }>;
}) {
  const cgst = Number(order.cgstAmount ?? 0);
  const sgst = Number(order.sgstAmount ?? 0);
  const igst = Number(order.igstAmount ?? 0);
  const payment = derivePaymentDisplay({
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    status: order.status,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId,
    codPrepaidAmount: order.codPrepaidAmount,
    codPrepayRequired: order.codPrepayRequired,
  });
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod ?? 'ONLINE',
    paymentMode: payment.mode,
    paymentModeLabel: payment.modeLabel,
    paymentStatusLabel: payment.statusLabel,
    paymentStatusTone: payment.statusTone,
    canShip: payment.canShip,
    razorpayOrderId: order.razorpayOrderId ?? null,
    cashfreeOrderId: order.cashfreeOrderId ?? null,
    razorpayPaymentId: order.razorpayPaymentId ?? null,
    razorpayPaymentIdMasked: maskSecret(order.razorpayPaymentId),
    razorpayVerified: Boolean(
      order.razorpaySignature &&
        (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIAL'),
    ),
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    shippingAddress: order.shippingAddress,
    shippingCity: order.shippingCity,
    shippingState: order.shippingState,
    shippingPincode: order.shippingPincode,
    subtotal: Number(order.subtotal),
    shippingFee: Number(order.shippingFee),
    discountAmount: Number(order.discountAmount ?? 0),
    codHandlingCharge: Number(order.codHandlingCharge ?? 0),
    prepaidDiscountAmount: Number(order.prepaidDiscountAmount ?? 0),
    codPrepayRequired: Number(order.codPrepayRequired ?? 0),
    codPrepaidAmount: Number(order.codPrepaidAmount ?? 0),
    codBalanceDue: codBalanceDue(order),
    total: Number(order.total),
    taxableAmount: Number(order.taxableAmount ?? 0),
    cgstAmount: cgst,
    sgstAmount: sgst,
    igstAmount: igst,
    gstPercent: Number(order.gstPercent ?? 0),
    gstAmount: cgst + sgst + igst,
    couponCode: order.couponCode ?? null,
    trackingNumber: order.trackingNumber ?? null,
    trackingUrl: order.trackingUrl ?? null,
    delhiveryWaybill: order.delhiveryWaybill ?? null,
    delhiveryStatus: order.delhiveryStatus ?? null,
    deliveryMethod: order.deliveryMethod ?? 'STANDARD',
    courierProvider: order.courierProvider ?? null,
    courierOrderId: order.courierOrderId ?? null,
    courierStatus: order.courierStatus ?? null,
    courierMeta: (order.courierMeta as Record<string, unknown> | null) ?? null,
    cancelReason: order.cancelReason ?? null,
    packageWeightKg:
      order.packageWeightKg != null ? Number(order.packageWeightKg) : null,
    packageLengthCm:
      order.packageLengthCm != null ? Number(order.packageLengthCm) : null,
    packageWidthCm:
      order.packageWidthCm != null ? Number(order.packageWidthCm) : null,
    packageHeightCm:
      order.packageHeightCm != null ? Number(order.packageHeightCm) : null,
    notes: order.notes ?? null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt?.toISOString?.() ?? order.createdAt.toISOString(),
    itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
    lineCount: order.items.length,
    items: order.items.map((i) => {
      const price = Number(i.price);
      return {
        id: i.id,
        productId: i.productId,
        name: i.name,
        price,
        quantity: i.quantity,
        lineTotal: price * i.quantity,
        image: normalizeMediaUrl(i.image),
        sku: i.product?.sku ?? null,
        slug: i.product?.slug ?? null,
        unit: i.product?.unit ?? null,
      };
    }),
  };
}
