import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  BorzoApiError,
  BorzoClient,
  BorzoOrder,
  borzoStatusEffect,
  mapBorzoOrder,
  verifyBorzoSignature,
} from './borzo.client';
import { StoreOrderLifecycleService, appendNote } from './store-order-lifecycle.service';
import {
  parseSameDayConfig,
  sameDayEligibility,
  sameDayFlatFee,
  SameDayConfig,
} from '../utils/same-day.util';

type CourierMeta = {
  riderName?: string | null;
  riderPhone?: string | null;
  trackingUrl?: string | null;
  quote?: number | null;
  history?: Array<{ at: string; status: string }>;
};

/**
 * Same-day local delivery: checkout quote + eligibility, rider booking (Borzo API or own rider),
 * Borzo status callbacks. Singleton with explicit tenantId.
 */
@Injectable()
export class StoreSameDayService {
  private readonly logger = new Logger(StoreSameDayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: StoreOrderLifecycleService,
  ) {}

  async loadConfig(tenantId: string) {
    const s = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: {
        sameDayConfig: true,
        borzoApiToken: true,
        borzoSandbox: true,
        borzoCallbackSecret: true,
        storeName: true,
        brandName: true,
        address: true,
        supportPhone: true,
      },
    });
    const cfg = parseSameDayConfig(s?.sameDayConfig);
    const pickup = {
      name: cfg.pickup.name || s?.brandName || s?.storeName || 'Store',
      phone: cfg.pickup.phone || s?.supportPhone || '',
      address: cfg.pickup.address || s?.address || '',
      note: cfg.pickup.note,
    };
    const borzo = s?.borzoApiToken?.trim()
      ? new BorzoClient({ token: s.borzoApiToken.trim(), sandbox: s.borzoSandbox !== false })
      : null;
    return { cfg: { ...cfg, pickup } as SameDayConfig, borzo, callbackSecret: s?.borzoCallbackSecret ?? '' };
  }

  /**
   * Checkout quote. FLAT fee by default; LIVE asks Borzo for the real price when a full
   * address is known and falls back to the flat fee on any error.
   */
  async quote(
    tenantId: string,
    input: {
      pincode?: string | null;
      merchandise: number;
      address?: string | null;
      city?: string | null;
      hasDropship?: boolean;
      lat?: number | null;
      lng?: number | null;
    },
  ) {
    const { cfg, borzo } = await this.loadConfig(tenantId);
    const elig = sameDayEligibility(cfg, { pincode: input.pincode, hasDropship: input.hasDropship });
    const flat = sameDayFlatFee(cfg, input.merchandise);
    let fee = flat;
    let feeSource: 'FLAT' | 'LIVE' = 'FLAT';
    if (
      elig.available &&
      cfg.feeMode === 'LIVE' &&
      borzo &&
      flat > 0 &&
      (input.address?.trim() || (input.lat != null && input.lng != null)) &&
      cfg.pickup.address
    ) {
      try {
        const q = await borzo.calculate({
          matter: 'Gift parcel',
          totalWeightKg: 1,
          vehicleTypeId: cfg.vehicleTypeId,
          pickup: { address: cfg.pickup.address, phone: cfg.pickup.phone || '9999999999' },
          drop: {
            address: [input.address, input.city, input.pincode].filter(Boolean).join(', '),
            phone: '9999999999',
            latitude: input.lat,
            longitude: input.lng,
          },
        });
        if (q.amount > 0) {
          fee = Math.ceil(q.amount / 10) * 10; // round up to ₹10
          feeSource = 'LIVE';
        }
      } catch (e) {
        this.logger.warn(`Borzo quote fallback to flat: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return {
      method: 'SAME_DAY' as const,
      available: elig.available,
      reason: elig.reason,
      fee: elig.available ? fee : null,
      feeSource,
      etaLabel: cfg.etaLabel,
      cutoffHour: cfg.cutoffHour,
      codAllowed: false,
      enabled: cfg.enabled,
    };
  }

  /** Book a rider for a paid same-day order (Borzo API, or record your own rider). */
  async book(
    tenantId: string,
    orderId: string,
    input: {
      provider?: 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL';
      riderName?: string;
      riderPhone?: string;
      note?: string;
      externalOrderId?: string;
      trackingUrl?: string;
    },
  ) {
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED') {
      throw new BadRequestException(`Order is ${order.status}`);
    }
    if (order.paymentStatus !== 'PAID') {
      throw new BadRequestException('Same-day orders are prepaid — this order is not paid yet');
    }
    const active = order.courierOrderId && !['canceled', 'cancelled'].includes((order.courierStatus ?? '').toLowerCase());
    if (active) throw new BadRequestException('A rider is already booked — cancel it first');

    const { cfg, borzo } = await this.loadConfig(tenantId);
    const provider = input.provider ?? cfg.provider;
    const meta: CourierMeta = { ...(order.courierMeta as CourierMeta | null) };

    if (provider === 'MANUAL' || provider === 'DELHIVERY_LOCAL') {
      // Delhivery Local (Direct Intracity) has no public API: book in the Delhivery Direct app,
      // then record its order ID here so the customer and admin see one status.
      const externalId = input.externalOrderId?.trim();
      if (provider === 'DELHIVERY_LOCAL' && !externalId) {
        throw new BadRequestException('Enter the Delhivery Direct order ID (book it in the Delhivery Direct app first)');
      }
      const trackingUrl = input.trackingUrl?.trim();
      if (trackingUrl && !/^https:\/\//i.test(trackingUrl)) {
        throw new BadRequestException('Tracking link must start with https://');
      }
      const updated = await this.prisma.storeOrder.update({
        where: { id: order.id },
        data: {
          deliveryMethod: 'SAME_DAY',
          courierProvider: provider,
          courierOrderId: externalId || `manual-${Date.now()}`,
          courierStatus: 'assigned',
          ...(trackingUrl ? { trackingUrl } : {}),
          courierMeta: {
            ...meta,
            trackingUrl: trackingUrl || meta.trackingUrl || null,
            riderName: input.riderName?.trim() || null,
            riderPhone: input.riderPhone?.trim() || null,
            history: [...(meta.history ?? []), { at: new Date().toISOString(), status: 'assigned' }],
          } as Prisma.InputJsonValue,
        },
      });
      // Own rider takes the parcel now → out for delivery (customer gets the "shipped" message).
      await this.lifecycle.markShipped(order.id, tenantId);
      return { order: updated, provider };
    }

    if (!borzo) throw new BadRequestException('Borzo API token missing — add it in Settings → Same-day delivery');
    if (!cfg.pickup.address || !cfg.pickup.phone) {
      throw new BadRequestException('Set the pickup address and phone in Settings → Same-day delivery');
    }

    const weight = Number(order.packageWeightKg ?? 0) || 1;
    let created: BorzoOrder;
    try {
      created = await borzo.create({
        matter: order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ').slice(0, 280) || 'Gift parcel',
        totalWeightKg: weight,
        vehicleTypeId: cfg.vehicleTypeId,
        pickup: {
          address: cfg.pickup.address,
          phone: cfg.pickup.phone,
          name: cfg.pickup.name,
          note: [cfg.pickup.note, `Order ${order.orderNumber}`].filter(Boolean).join(' · '),
        },
        drop: {
          address: [order.shippingAddress, order.shippingCity, order.shippingPincode].filter(Boolean).join(', '),
          phone: order.customerPhone,
          name: order.customerName,
          note: [input.note, `Order ${order.orderNumber}. Prepaid — do not collect cash.`].filter(Boolean).join(' '),
          clientOrderId: order.orderNumber,
          latitude: order.shippingLat,
          longitude: order.shippingLng,
        },
      });
    } catch (e) {
      throw new BadRequestException(e instanceof BorzoApiError ? e.message : 'Borzo booking failed');
    }

    const updated = await this.prisma.storeOrder.update({
      where: { id: order.id },
      data: {
        deliveryMethod: 'SAME_DAY',
        courierProvider: 'BORZO',
        courierOrderId: created.orderId,
        courierStatus: created.status || 'new',
        trackingNumber: created.orderId,
        ...(created.trackingUrl ? { trackingUrl: created.trackingUrl } : {}),
        courierMeta: {
          ...meta,
          trackingUrl: created.trackingUrl,
          quote: created.paymentAmount,
          riderName: created.courier?.name ?? null,
          riderPhone: created.courier?.phone ?? null,
          history: [...(meta.history ?? []), { at: new Date().toISOString(), status: created.status || 'new' }],
        } as Prisma.InputJsonValue,
        ...(order.status === 'CONFIRMED' ? { status: 'PROCESSING' } : {}),
      },
    });
    await this.applyEffect(updated.id, tenantId, created);
    return { order: updated, provider: 'BORZO' as const, borzo: { orderId: created.orderId, amount: created.paymentAmount } };
  }

  async cancelBooking(tenantId: string, orderId: string) {
    const order = await this.prisma.storeOrder.findFirst({ where: { id: orderId, tenantId } });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.courierOrderId) throw new BadRequestException('No rider booked');
    if (order.courierProvider === 'BORZO') {
      const { borzo } = await this.loadConfig(tenantId);
      if (!borzo) throw new BadRequestException('Borzo API token missing');
      try {
        await borzo.cancel(order.courierOrderId);
      } catch (e) {
        throw new BadRequestException(e instanceof BorzoApiError ? e.message : 'Borzo cancel failed');
      }
    }
    return this.recordCourierCancelled(order.id, tenantId, 'cancelled by store');
  }

  /** Pull latest status from Borzo (fallback when callbacks are not configured). */
  async refresh(tenantId: string, orderId: string) {
    const order = await this.prisma.storeOrder.findFirst({ where: { id: orderId, tenantId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.courierProvider !== 'BORZO' || !order.courierOrderId) {
      return { order, refreshed: false };
    }
    const { borzo } = await this.loadConfig(tenantId);
    if (!borzo) throw new BadRequestException('Borzo API token missing');
    const remote = await borzo.get(order.courierOrderId);
    if (!remote) return { order, refreshed: false };
    await this.recordBorzo(order.id, tenantId, remote);
    const fresh = await this.prisma.storeOrder.findFirst({ where: { id: orderId, tenantId } });
    return { order: fresh, refreshed: true };
  }

  /** Borzo callback (order_changed). Signature checked with the owning store's secret. */
  async handleBorzoCallback(rawBody: string, signature: string | undefined) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      this.logger.warn(`Borzo webhook: invalid JSON (${rawBody.length} bytes)`);
      throw new BadRequestException('invalid json');
    }
    const orderBlock = (parsed.order ?? {}) as Record<string, unknown>;
    const borzoId = String(orderBlock.order_id ?? '').trim();
    // Log ids and statuses only — never the body, addresses, phones or signature.
    // warn level: main.ts only prints warn/error, and Borzo sends a few calls per order.
    const tag = `Borzo webhook #${borzoId || '-'} event=${String(parsed.event_type ?? '-')} status=${String(orderBlock.status ?? '-')}`;
    if (!borzoId) {
      this.logger.warn(`${tag}: ignored, no order_id`);
      return { ignored: true, reason: 'no order_id' };
    }

    const order = await this.prisma.storeOrder.findFirst({
      where: { courierProvider: 'BORZO', courierOrderId: borzoId },
    });
    if (!order) {
      this.logger.warn(`${tag}: ignored, no store order booked with this Borzo id`);
      return { ignored: true, reason: 'order not found' };
    }

    const { callbackSecret } = await this.loadConfig(order.tenantId);
    if (!verifyBorzoSignature(rawBody, signature, callbackSecret)) {
      this.logger.warn(
        `${tag} order=${order.orderNumber}: rejected, ${signature ? 'signature does not match the callback secret' : 'no X-DV-Signature header'}${callbackSecret ? '' : ' (no callback secret saved)'}`,
      );
      throw new BadRequestException('Invalid Borzo signature');
    }
    await this.recordBorzo(order.id, order.tenantId, mapBorzoOrder(orderBlock));
    this.logger.warn(`${tag} order=${order.orderNumber}: saved`);
    return { ok: true, orderId: order.id };
  }

  private async recordBorzo(orderId: string, tenantId: string, remote: BorzoOrder) {
    const order = await this.prisma.storeOrder.findFirst({ where: { id: orderId, tenantId } });
    if (!order) return;
    const meta: CourierMeta = { ...(order.courierMeta as CourierMeta | null) };
    const statusChanged = (order.courierStatus ?? '') !== remote.status;
    await this.prisma.storeOrder.update({
      where: { id: orderId },
      data: {
        courierStatus: remote.status || order.courierStatus,
        ...(remote.trackingUrl ? { trackingUrl: remote.trackingUrl } : {}),
        courierMeta: {
          ...meta,
          trackingUrl: remote.trackingUrl ?? meta.trackingUrl ?? null,
          riderName: remote.courier?.name ?? meta.riderName ?? null,
          riderPhone: remote.courier?.phone ?? meta.riderPhone ?? null,
          history: statusChanged
            ? [...(meta.history ?? []), { at: new Date().toISOString(), status: remote.status }]
            : meta.history ?? [],
        } as Prisma.InputJsonValue,
      },
    });
    await this.applyEffect(orderId, tenantId, remote);
  }

  private async applyEffect(orderId: string, tenantId: string, remote: BorzoOrder) {
    const effect = borzoStatusEffect(remote.status);
    if (effect === 'shipped') {
      await this.lifecycle.markShipped(orderId, tenantId, {
        trackingNumber: remote.orderId,
        ...(remote.trackingUrl ? { trackingUrl: remote.trackingUrl } : {}),
      });
    } else if (effect === 'delivered') {
      await this.lifecycle.markDelivered(orderId, tenantId);
    } else if (effect === 'courier_cancelled') {
      await this.recordCourierCancelled(orderId, tenantId, 'cancelled by Borzo');
    }
  }

  /** Rider booking cancelled — the order itself stays open so it can be rebooked. */
  private async recordCourierCancelled(orderId: string, tenantId: string, why: string) {
    const order = await this.prisma.storeOrder.findFirst({ where: { id: orderId, tenantId } });
    if (!order) throw new NotFoundException('Order not found');
    const meta: CourierMeta = { ...(order.courierMeta as CourierMeta | null) };
    return this.prisma.storeOrder.update({
      where: { id: orderId },
      data: {
        courierStatus: 'canceled',
        courierOrderId: null,
        trackingUrl: null,
        notes: appendNote(order.notes, `Same-day rider ${order.courierOrderId ?? ''} ${why}`),
        courierMeta: {
          ...meta,
          trackingUrl: null,
          riderName: null,
          riderPhone: null,
          history: [...(meta.history ?? []), { at: new Date().toISOString(), status: 'canceled' }],
        } as Prisma.InputJsonValue,
        ...(order.status === 'SHIPPED' || order.status === 'PROCESSING' ? { status: 'CONFIRMED' } : {}),
      },
    });
  }
}
