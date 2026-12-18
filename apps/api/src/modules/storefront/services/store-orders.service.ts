import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { StoreOrderStatus } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  AdminOrdersQueryDto,
  AdminOrderStatusDto,
  CreateStoreOrderDto,
  TrackOrderQueryDto,
} from '../dto/storefront.dto';
import {
  generateOrderNumber,
  mapOrder,
  computePaymentAdjustedTotal,
  computeCodPrepayRequired,
} from '../utils/storefront.utils';
import { StoreCouponsService } from './store-coupons.service';
import { StoreSettingsService } from './store-settings.service';
import { StorefrontTenantService } from './storefront-tenant.service';
import { computeOrderGst } from './store-accounting.service';
import {
  calculateTieredShippingFee,
  parseShippingTiers,
  ShippingChargeMode,
} from '../utils/shipping-tiers.util';

import { StoreDelhiveryService } from './store-delhivery.service';
import { StoreOrderWhatsAppService } from './store-order-whatsapp.service';
import { StoreOrderLifecycleService, assertAdminTransition } from './store-order-lifecycle.service';
import { StoreSameDayService } from './store-same-day.service';

export type StoreOrderRequestMeta = {
  clientIp?: string;
  userAgent?: string;
};

@Injectable()
export class StoreOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly settings: StoreSettingsService,
    private readonly coupons: StoreCouponsService,
    private readonly delhiverySvc: StoreDelhiveryService,
    private readonly orderWhatsApp: StoreOrderWhatsAppService,
    private readonly lifecycle: StoreOrderLifecycleService,
    private readonly sameDay: StoreSameDayService,
  ) {}

  async create(dto: CreateStoreOrderDto, reqMeta?: StoreOrderRequestMeta) {
    const tenantId = await this.tenant.getTenantId();
    const shipping = await this.settings.getShippingRules();
    const store = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: {
        defaultGstPercent: true,
        placeOfSupplyState: true,
        shippingFee: true,
        freeShippingMin: true,
        shippingChargeMode: true,
        shippingTiers: true,
        delhiveryEnabled: true,
        codEnabled: true,
        codHandlingCharge: true,
        prepaidDiscount: true,
      },
    });

    const deliveryMethod = dto.deliveryMethod === 'SAME_DAY' ? 'SAME_DAY' : 'STANDARD';
    if (deliveryMethod === 'SAME_DAY' && dto.paymentMethod === 'COD') {
      throw new BadRequestException(
        'Same-day delivery is prepaid only. Choose online payment, or standard delivery for COD.',
      );
    }

    if (deliveryMethod === 'STANDARD' && store?.delhiveryEnabled && dto.shippingPincode) {
      const svc = await this.delhiverySvc
        .checkServiceability(dto.shippingPincode)
        .catch(() => null); // Delhivery token missing / offline — allow order
      if (svc && !svc.checkFailed && !svc.serviceable) {
        throw new BadRequestException(
          `Delivery not available to pincode ${dto.shippingPincode}. Try another address or contact support.`,
        );
      }
    }

    if (!dto.items?.length) {
      throw new BadRequestException('Order must have at least one item');
    }

    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.storeProduct.findMany({
      where: { tenantId, id: { in: productIds }, active: true },
    });

    if (products.length !== new Set(productIds).size) {
      throw new BadRequestException('One or more products not found or inactive');
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    let subtotal = 0;
    const lineData: Array<{
      productId: string;
      name: string;
      price: number;
      quantity: number;
      image: string | null;
    }> = [];

    for (const item of dto.items) {
      const product = productMap.get(item.productId)!;
      if (product.fulfillmentType !== 'DROPSHIP' && product.stock < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for ${product.name}. Available: ${product.stock}`,
        );
      }
      const price = Number(product.price);
      subtotal += price * item.quantity;
      lineData.push({
        productId: product.id,
        name: product.name,
        price,
        quantity: item.quantity,
        image: product.image,
      });
    }

    let discountAmount = 0;
    let couponCode: string | null = null;
    if (dto.couponCode?.trim()) {
      const validated = await this.coupons.validate(dto.couponCode, subtotal);
      discountAmount = validated.discountAmount;
      couponCode = validated.code;
    }

    let sameDayFee: number | null = null;
    if (deliveryMethod === 'SAME_DAY') {
      const q = await this.sameDay.quote(tenantId, {
        pincode: dto.shippingPincode,
        merchandise: Math.max(0, subtotal - discountAmount),
        address: dto.shippingAddress,
        city: dto.shippingCity,
        hasDropship: products.some((p) => p.fulfillmentType === 'DROPSHIP'),
        lat: dto.shippingLat,
        lng: dto.shippingLng,
      });
      if (!q.available || q.fee == null) {
        throw new BadRequestException(q.reason || 'Same-day delivery is not available for this order');
      }
      sameDayFee = q.fee;
    }

    // LIVE mode: same courier quote the checkout showed (cached), so the order total matches.
    const shippingFee =
      sameDayFee != null
        ? sameDayFee
        : store?.shippingChargeMode === 'LIVE'
        ? (
            await this.delhiverySvc.calculateShipping({
              subtotal: Math.max(0, subtotal - discountAmount),
              pincode: dto.shippingPincode,
              items: dto.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
            })
          ).fee
        : calculateTieredShippingFee({
            merchandiseAmount: Math.max(0, subtotal - discountAmount),
            baseFee: Number(store?.shippingFee ?? shipping.shippingFee),
            freeShippingMin: Number(store?.freeShippingMin ?? shipping.freeShippingMin),
            chargeMode: (store?.shippingChargeMode || 'EXCLUDED') as ShippingChargeMode,
            tiers: parseShippingTiers(store?.shippingTiers),
          }).fee;
    const paymentMethod = dto.paymentMethod === 'COD' ? 'COD' : 'ONLINE';
    if (paymentMethod === 'COD' && !store?.codEnabled) {
      throw new BadRequestException('Cash on Delivery is not available');
    }
    const baseTotal = Math.max(0, subtotal - discountAmount) + shippingFee;
    const codHandlingSetting = Number(store?.codHandlingCharge ?? 50);
    const prepaidDiscountSetting = Number(store?.prepaidDiscount ?? 50);
    const paymentAdj = computePaymentAdjustedTotal(
      baseTotal,
      paymentMethod,
      codHandlingSetting,
      prepaidDiscountSetting,
    );
    const total = paymentAdj.total;
    const codPrepayRequired =
      paymentMethod === 'COD'
        ? computeCodPrepayRequired(shippingFee, paymentAdj.total)
        : 0;
    const orderNumber = generateOrderNumber();
    const gst = computeOrderGst({
      total,
      shippingState: dto.shippingState,
      placeOfSupplyState: store?.placeOfSupplyState ?? null,
      defaultGstPercent: Number(store?.defaultGstPercent ?? 0),
    });

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.storeOrder.create({
        data: {
          tenantId,
          orderNumber,
          customerName: dto.customerName,
          customerEmail: dto.customerEmail.toLowerCase(),
          customerPhone: dto.customerPhone,
          shippingAddress: dto.shippingAddress,
          shippingCity: dto.shippingCity,
          shippingState: dto.shippingState,
          shippingPincode: dto.shippingPincode,
          ...(dto.shippingLat != null && dto.shippingLng != null
            ? { shippingLat: dto.shippingLat, shippingLng: dto.shippingLng }
            : {}),
          subtotal,
          shippingFee,
          discountAmount,
          codHandlingCharge: paymentAdj.codSurcharge,
          prepaidDiscountAmount: paymentAdj.prepaidDiscountAmount,
          total,
          taxableAmount: gst.taxableAmount,
          cgstAmount: gst.cgstAmount,
          sgstAmount: gst.sgstAmount,
          igstAmount: gst.igstAmount,
          gstPercent: gst.gstPercent,
          couponCode,
          notes: dto.notes,
          paymentMethod,
          deliveryMethod,
          codPrepayRequired,
          codPrepaidAmount: 0,
          metaFbc: dto.metaFbc?.trim() || null,
          metaFbp: dto.metaFbp?.trim() || null,
          metaClientIp: reqMeta?.clientIp?.trim() || null,
          metaUserAgent: reqMeta?.userAgent?.trim() || null,
          utmSource: dto.utmSource?.trim().toLowerCase() || null,
          utmMedium: dto.utmMedium?.trim().toLowerCase() || null,
          utmCampaign: dto.utmCampaign?.trim() || null,
          utmContent: dto.utmContent?.trim() || null,
          utmTerm: dto.utmTerm?.trim() || null,
          gclid: dto.gclid?.trim() || null,
          landingPage: dto.landingPage?.trim() || null,
          referrer: dto.referrer?.trim() || null,
          status: 'PENDING',
          paymentStatus: 'PENDING',
          items: {
            create: lineData.map((l) => ({
              productId: l.productId,
              name: l.name,
              price: l.price,
              quantity: l.quantity,
              image: l.image,
            })),
          },
        },
        include: { items: true },
      });

      return created;
    });

    // One open checkout per customer: older unpaid attempts are superseded (they revive if paid later).
    // Staff are alerted on payment, not here, so abandoned carts don't spam the team.
    void this.supersedeOlderUnpaid(tenantId, order.id, order.orderNumber, order.customerEmail, order.customerPhone).catch(
      () => undefined,
    );

    return { order: mapOrder(order) };
  }

  private async supersedeOlderUnpaid(
    tenantId: string,
    keepId: string,
    newNumber: string,
    email: string,
    phone: string,
  ) {
    const older = await this.prisma.storeOrder.findMany({
      where: {
        tenantId,
        id: { not: keepId },
        status: 'PENDING',
        paymentStatus: { in: ['PENDING', 'FAILED'] },
        customerEmail: email,
        customerPhone: phone,
        createdAt: { gte: new Date(Date.now() - 48 * 3600_000) },
      },
      select: { id: true },
    });
    for (const o of older) {
      await this.lifecycle.cancel(o.id, tenantId, { reason: `Replaced by checkout ${newNumber}` });
    }
  }

  async listForCustomerEmail(email: string, limit = 20) {
    const tenantId = await this.tenant.getTenantId();
    const orders = await this.prisma.storeOrder.findMany({
      where: { tenantId, customerEmail: email.toLowerCase() },
      include: StoreOrdersService.orderItemsWithProduct,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 50),
    });
    return { orders: orders.map(mapOrder) };
  }

  async track(query: TrackOrderQueryDto) {
    const tenantId = await this.tenant.getTenantId();

    const order = await this.prisma.storeOrder.findFirst({
      where: {
        tenantId,
        orderNumber: query.orderNumber,
        customerEmail: query.email.toLowerCase(),
      },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.delhiveryWaybill || order.trackingNumber) {
      try {
        await this.delhiverySvc.refreshTracking(order.id);
        const fresh = await this.prisma.storeOrder.findFirst({
          where: { id: order.id, tenantId },
          include: { items: true },
        });
        if (fresh) {
          return { order: mapOrder(fresh) };
        }
      } catch {
        /* offline or token missing — return cached status */
      }
    }

    return { order: mapOrder(order) };
  }

  async attachRazorpayOrderId(orderId: string, razorpayOrderId: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.prisma.storeOrder.updateMany({
      where: { id: orderId, tenantId },
      data: { razorpayOrderId },
    });
  }

  async attachCashfreeOrderId(orderId: string, cashfreeOrderId: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.prisma.storeOrder.updateMany({
      where: { id: orderId, tenantId },
      data: { cashfreeOrderId },
    });
  }

  async findByCashfreeOrderIdGlobal(cashfreeOrderId: string) {
    return this.prisma.storeOrder.findFirst({
      where: { cashfreeOrderId },
      include: { items: true },
    });
  }

  private static readonly orderItemsWithProduct = {
    items: {
      include: {
        product: { select: { sku: true, slug: true, unit: true } },
      },
    },
  };

  async findById(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: StoreOrdersService.orderItemsWithProduct,
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async findByRazorpayOrderId(razorpayOrderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { razorpayOrderId, tenantId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async getAdmin(orderId: string) {
    const order = await this.findById(orderId);
    return { order: mapOrder(order) };
  }

  async listAdmin(query: AdminOrdersQueryDto = {}) {
    const tenantId = await this.tenant.getTenantId();
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { tenantId };
    if (query.status) where.status = query.status;
    if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { customerName: { contains: q, mode: 'insensitive' } },
        { customerEmail: { contains: q, mode: 'insensitive' } },
        { customerPhone: { contains: q } },
      ];
    }

    const [orders, total, pendingPaymentCount, paidCount] = await Promise.all([
      this.prisma.storeOrder.findMany({
        where,
        include: StoreOrdersService.orderItemsWithProduct,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.storeOrder.count({ where }),
      this.prisma.storeOrder.count({ where: { tenantId, paymentStatus: 'PENDING' } }),
      this.prisma.storeOrder.count({ where: { tenantId, paymentStatus: 'PAID' } }),
    ]);

    return {
      orders: orders.map((o) => mapOrder(o)),
      summary: { pendingPaymentCount, paidCount },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Remove a cancelled order that never took money (no prepay, no payment,
   * no courier booking). Paid orders stay for GST and refund history.
   */
  async deleteUnpaidCancelled(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        delhiveryWaybill: true,
        trackingNumber: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'CANCELLED') {
      throw new BadRequestException('Cancel the order first, then delete it.');
    }
    if (order.paymentStatus !== 'PENDING' && order.paymentStatus !== 'FAILED') {
      throw new BadRequestException(
        'This order took a payment, so it stays for GST and refund records.',
      );
    }
    if (order.delhiveryWaybill || order.trackingNumber) {
      throw new BadRequestException('This order had a courier booking, so it stays in history.');
    }
    await this.prisma.storeOrder.delete({ where: { id: order.id } });
    return { ok: true, id: order.id, orderNumber: order.orderNumber };
  }

  async updateStatus(orderId: string, dto: AdminOrderStatusDto) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!existing) throw new NotFoundException('Order not found');
    const target = (dto.status ?? existing.status) as StoreOrderStatus;
    assertAdminTransition(existing.status, target);

    // Details first (package size, notes, tracking) — no status change here.
    await this.prisma.storeOrder.update({
      where: { id: orderId },
      data: {
        ...(dto.trackingNumber !== undefined ? { trackingNumber: dto.trackingNumber || null } : {}),
        ...(dto.trackingUrl !== undefined ? { trackingUrl: dto.trackingUrl || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.packageWeightKg !== undefined ? { packageWeightKg: dto.packageWeightKg } : {}),
        ...(dto.packageLengthCm !== undefined ? { packageLengthCm: dto.packageLengthCm } : {}),
        ...(dto.packageWidthCm !== undefined ? { packageWidthCm: dto.packageWidthCm } : {}),
        ...(dto.packageHeightCm !== undefined ? { packageHeightCm: dto.packageHeightCm } : {}),
      },
    });

    if (target !== existing.status) {
      if (target === 'CANCELLED') {
        await this.lifecycle.cancel(orderId, tenantId, { reason: 'Cancelled by store' });
      } else if (target === 'SHIPPED') {
        await this.lifecycle.markShipped(orderId, tenantId);
      } else if (target === 'DELIVERED') {
        await this.lifecycle.markDelivered(orderId, tenantId);
      } else {
        await this.prisma.storeOrder.update({ where: { id: orderId }, data: { status: target } });
      }
    }

    const order = await this.prisma.storeOrder.findFirstOrThrow({
      where: { id: orderId, tenantId },
      include: StoreOrdersService.orderItemsWithProduct,
    });
    return { order: mapOrder(order) };
  }

  async markCodPrepayReceived(
    orderId: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
    explicitTenantId?: string,
  ) {
    return this.markPaid(orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature, explicitTenantId);
  }

  /** Mark COD cash collected. Works for prepaid-COD (PARTIAL) and legacy COD without prepay. */
  async collectCodBalance(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod !== 'COD') {
      throw new BadRequestException('Not a COD order');
    }
    const legacy = order.paymentStatus === 'PENDING' && Number(order.codPrepayRequired) === 0;
    if (order.paymentStatus !== 'PARTIAL' && !legacy) {
      throw new BadRequestException(
        order.paymentStatus === 'PAID'
          ? 'COD balance already collected'
          : 'Customer has not paid the delivery charge yet',
      );
    }
    if (order.status === 'CANCELLED') throw new BadRequestException('Order is cancelled');

    const paid = await this.prisma.storeOrder.update({
      where: { id: orderId },
      data: { paymentStatus: 'PAID' },
      include: StoreOrdersService.orderItemsWithProduct,
    });
    void this.orderWhatsApp.notify(tenantId, paid, 'cod_collected').catch(() => undefined);
    return { order: mapOrder(paid) };
  }

  /** Payment captured (browser verify, webhook or reconcile) — idempotent. */
  async markPaid(
    orderId: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
    explicitTenantId?: string,
  ) {
    const tenantId = explicitTenantId ?? (await this.tenant.getTenantId());
    const { order } = await this.lifecycle.confirmPayment(orderId, tenantId, {
      gatewayOrderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });
    return order;
  }

  async markPaymentFailed(orderId: string, explicitTenantId?: string) {
    const tenantId = explicitTenantId ?? (await this.tenant.getTenantId());
    await this.lifecycle.markPaymentFailed(orderId, tenantId);
  }

  /** Cancel + mark money returned (gateway refund already done by caller). */
  async markRefunded(orderId: string, reason = 'Refunded') {
    const tenantId = await this.tenant.getTenantId();
    return this.lifecycle.cancel(orderId, tenantId, { reason, refunded: true, notifyCustomer: true });
  }

  async cancelAdmin(orderId: string, opts: { refunded: boolean; reason: string }) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.lifecycle.cancel(orderId, tenantId, {
      reason: opts.reason,
      refunded: opts.refunded,
      notifyCustomer: opts.refunded,
    });
    return { order: mapOrder(order) };
  }

  async syncPayment(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const result = await this.lifecycle.reconcileOrder(orderId, tenantId);
    const order = await this.findById(orderId);
    return { result, order: mapOrder(order) };
  }

  async markDeliveredAdmin(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.lifecycle.markDelivered(orderId, tenantId);
    const order = await this.findById(orderId);
    return { order: mapOrder(order) };
  }
}
