import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StoreOrderStatus, StorePaymentStatus } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorefrontTenantService } from './storefront-tenant.service';
import { DelhiveryClient, DelhiveryCreds } from './delhivery.client';
import {
  calculateTieredShippingFee,
  parseShippingTiers,
  ShippingChargeMode,
  toWeightKg,
  volumetricWeightKg,
} from '../utils/shipping-tiers.util';
import { canManifestDelhivery, maskSecret, mapOrder } from '../utils/storefront.utils';
import { ShipDelhiveryDto } from '../dto/storefront.dto';
import { StoreSupplierService } from './store-supplier.service';
import { StoreOrderWhatsAppService } from './store-order-whatsapp.service';
import { StoreOrderLifecycleService } from './store-order-lifecycle.service';

export type PackageEstimate = {
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  quantity: number;
};

export type LiveRate = {
  /** Whole-rupee courier charge */
  fee: number;
  zone: string | null;
  /** Billed slab weight */
  weightKg: number;
  originPin: string;
};

@Injectable()
export class StoreDelhiveryService {
  private readonly logger = new Logger(StoreDelhiveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly delhivery: DelhiveryClient,
    private readonly config: ConfigService,
    private readonly suppliers: StoreSupplierService,
    private readonly orderWhatsApp: StoreOrderWhatsAppService,
    private readonly lifecycle: StoreOrderLifecycleService,
  ) {}

  async resolveCreds(tenantId?: string): Promise<DelhiveryCreds> {
    const tid = tenantId ?? (await this.tenant.getTenantId());
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId: tid },
    });
    const global = this.delhivery.globalCreds();
    const token = (
      settings?.delhiveryApiToken ||
      global.token ||
      ''
    ).trim();
    const clientName = (
      settings?.delhiveryClientName ||
      global.clientName ||
      settings?.storeName ||
      ''
    ).trim();
    const mode =
      (settings?.delhiveryMode as DelhiveryCreds['mode']) ||
      global.mode ||
      'STAGING';

    if (!token) {
      throw new BadRequestException(
        'Delhivery API token missing — set tenant Settings or global DELHIVERY_API_TOKEN',
      );
    }
    return {
      token,
      clientName: clientName || 'Gumasta',
      mode: mode === 'PRODUCTION' ? 'PRODUCTION' : 'STAGING',
    };
  }

  async getShippingConfig(tenantId?: string) {
    const tid = tenantId ?? (await this.tenant.getTenantId());
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId: tid },
    });
    const global = this.delhivery.globalCreds();
    const tiers = parseShippingTiers(settings?.shippingTiers);
    const siteBase = settings?.customDomain
      ? `https://${settings.customDomain.replace(/^https?:\/\//, '').replace(/\/$/, '')}`
      : (this.config.get<string>('PUBLIC_API_URL') ||
          this.config.get<string>('NEXT_PUBLIC_API_URL') ||
          ''
        ).replace(/\/$/, '');
    return {
      delhiveryEnabled: Boolean(settings?.delhiveryEnabled),
      delhiveryMode: settings?.delhiveryMode || global.mode || 'STAGING',
      delhiveryClientName: settings?.delhiveryClientName || global.clientName || null,
      hasTenantToken: Boolean(settings?.delhiveryApiToken),
      hasGlobalToken: Boolean(global.token),
      delhiveryApiToken: maskSecret(settings?.delhiveryApiToken),
      delhiveryWebhookSecret: maskSecret(settings?.delhiveryWebhookSecret),
      shippingChargeMode: (settings?.shippingChargeMode ||
        'EXCLUDED') as ShippingChargeMode,
      shippingFee: Number(settings?.shippingFee ?? 49),
      freeShippingMin: Number(settings?.freeShippingMin ?? 499),
      shippingTiers: tiers.length
        ? tiers
        : [
            { min: 0, max: 499.99, type: 'FULL' },
            { min: 500, max: 999.99, type: 'PERCENT', value: 50 },
            { min: 1000, max: null, type: 'FREE' },
          ],
      webhookUrl: siteBase
        ? `${siteBase}/api/webhooks/delhivery`
        : `${(this.config.get<string>('PUBLIC_API_URL') || this.config.get<string>('NEXT_PUBLIC_API_URL') || '').replace(/\/$/, '')}/api/webhooks/delhivery`,
    };
  }

  /** Live courier quotes keyed by tenant/origin/dest/weight-bucket; 15 min TTL. */
  private readonly rateCache = new Map<string, { at: number; value: LiveRate | null }>();

  /** Parcel weight (kg) for cart lines, using product weight/dimensions; 0.5 kg minimum. */
  async cartWeightKg(
    tenantId: string,
    items: Array<{ productId: string; quantity: number }>,
  ): Promise<number> {
    if (!items.length) return 0.5;
    const products = await this.prisma.storeProduct.findMany({
      where: { tenantId, id: { in: items.map((i) => i.productId) } },
      select: { id: true, weight: true, unit: true, lengthCm: true, widthCm: true, heightCm: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    return this.computePackageFromItems(
      items.map((i) => ({ quantity: i.quantity, product: byId.get(i.productId) ?? null })),
    ).weightKg;
  }

  /**
   * Courier charge for this parcel from the store's default pickup pincode.
   * Rounded up to whole rupees. Null when Delhivery is off, has no pickup pin, or the API fails.
   */
  async liveCourierRate(
    tenantId: string,
    destPin: string,
    weightKg: number,
  ): Promise<LiveRate | null> {
    const pin = destPin.replace(/\D/g, '').slice(0, 6);
    if (pin.length !== 6) return null;
    const origin = await this.prisma.storePickupLocation.findFirst({
      where: { tenantId, active: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      select: { pincode: true },
    });
    const originPin = origin?.pincode?.replace(/\D/g, '').slice(0, 6);
    if (!originPin || originPin.length !== 6) return null;
    // Courier slabs are 500 g, so bucket weight to keep the cache useful.
    const grams = Math.max(500, Math.ceil((weightKg * 1000) / 500) * 500);
    const key = `${tenantId}:${originPin}:${pin}:${grams}`;
    const hit = this.rateCache.get(key);
    if (hit && Date.now() - hit.at < 15 * 60_000) return hit.value;
    let value: LiveRate | null = null;
    try {
      const creds = await this.resolveCreds(tenantId);
      const r = await this.delhivery.calculateCharges(creds, {
        originPin,
        destPin: pin,
        weightGrams: grams,
        payment: 'Pre-paid',
      });
      value = r ? { fee: Math.ceil(r.total), zone: r.zone, weightKg: grams / 1000, originPin } : null;
    } catch (e) {
      this.logger.warn(`Live rate skip: ${String(e)}`);
    }
    this.rateCache.set(key, { at: Date.now(), value });
    if (this.rateCache.size > 2000) this.rateCache.clear();
    return value;
  }

  async calculateShipping(params: {
    subtotal: number;
    pincode?: string;
    items?: Array<{ productId: string; quantity: number }>;
  }) {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    const chargeMode = (settings?.shippingChargeMode ||
      'EXCLUDED') as ShippingChargeMode;
    const tiers = parseShippingTiers(settings?.shippingTiers);

    let live: LiveRate | null = null;
    let rateSource: 'FLAT' | 'LIVE' | 'FALLBACK' = 'FLAT';
    if (chargeMode === 'LIVE') {
      rateSource = 'FALLBACK';
      if (params.pincode && settings?.delhiveryEnabled) {
        const weightKg = await this.cartWeightKg(tenantId, params.items ?? []);
        live = await this.liveCourierRate(tenantId, params.pincode, weightKg);
        if (live) rateSource = 'LIVE';
      }
    }

    // LIVE: courier price, but never below the store's shipping fee (it is the minimum).
    const flatFee = Number(settings?.shippingFee ?? 49);
    const quote = calculateTieredShippingFee({
      merchandiseAmount: params.subtotal,
      baseFee: live ? Math.max(live.fee, flatFee) : flatFee,
      freeShippingMin: Number(settings?.freeShippingMin ?? 499),
      chargeMode,
      tiers,
    });

    let serviceability: Awaited<
      ReturnType<DelhiveryClient['checkPincode']>
    > | null = null;
    if (params.pincode && settings?.delhiveryEnabled) {
      try {
        const creds = await this.resolveCreds(tenantId);
        serviceability = await this.delhivery.checkPincode(
          creds,
          params.pincode,
        );
      } catch (e) {
        this.logger.warn(`Serviceability skip: ${String(e)}`);
        serviceability = {
          serviceable: false,
          prepaid: false,
          cod: false,
          district: null,
          stateCode: null,
          stateName: null,
          oda: false,
          checkFailed: true,
          pincode: params.pincode,
          httpStatus: 0,
          modeUsed: 'STAGING',
          raw: { error: String(e) },
        };
      }
    }

    return {
      ...quote,
      chargeMode,
      rateSource,
      liveRate: live,
      pincode: params.pincode || null,
      serviceability,
      delhiveryEnabled: Boolean(settings?.delhiveryEnabled),
    };
  }

  async checkServiceability(pincode: string) {
    const creds = await this.resolveCreds();
    return this.delhivery.checkPincode(creds, pincode);
  }

  // ── Warehouses / pickup locations ─────────────────────

  async listPickupLocations() {
    const tenantId = await this.tenant.getTenantId();
    const locations = await this.prisma.storePickupLocation.findMany({
      where: { tenantId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { locations };
  }

  async createPickupLocation(dto: {
    name: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    country?: string;
    contactPerson?: string;
    email?: string;
    isDefault?: boolean;
    syncToDelhivery?: boolean;
    /** Warehouse already exists in Delhivery (created by SPOC) — skip create API */
    existingInDelhivery?: boolean;
  }) {
    const tenantId = await this.tenant.getTenantId();
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('name required');
    if (!/^[6-9]\d{9}$/.test(dto.phone.replace(/\D/g, '').slice(-10))) {
      throw new BadRequestException('Valid 10-digit phone required');
    }
    const pin = dto.pincode.replace(/\D/g, '').slice(0, 6);
    if (pin.length !== 6) throw new BadRequestException('Valid 6-digit pincode required');

    if (dto.isDefault) {
      await this.prisma.storePickupLocation.updateMany({
        where: { tenantId },
        data: { isDefault: false },
      });
    }

    const count = await this.prisma.storePickupLocation.count({
      where: { tenantId },
    });

    let delhiverySynced = Boolean(dto.existingInDelhivery);
    let delhiveryRaw: unknown = null;
    if (dto.existingInDelhivery) {
      delhiveryRaw = { source: 'existing_in_delhivery' };
    } else if (dto.syncToDelhivery !== false) {
      try {
        const creds = await this.resolveCreds(tenantId);
        const result = await this.delhivery.createWarehouse(creds, {
          name,
          phone: dto.phone.replace(/\D/g, '').slice(-10),
          address: dto.address,
          city: dto.city,
          state: dto.state,
          pin,
          country: dto.country || 'India',
          email: dto.email,
        });
        delhiverySynced = result.ok;
        delhiveryRaw = result.raw;
        if (!result.ok) {
          this.logger.warn(
            `Delhivery warehouse create failed: ${JSON.stringify(result.raw)}`,
          );
        }
      } catch (e) {
        this.logger.warn(`Warehouse sync skipped: ${String(e)}`);
      }
    }

    const location = await this.prisma.storePickupLocation.create({
      data: {
        tenantId,
        name,
        phone: dto.phone.replace(/\D/g, '').slice(-10),
        address: dto.address,
        city: dto.city,
        state: dto.state,
        pincode: pin,
        country: dto.country || 'India',
        contactPerson: dto.contactPerson,
        email: dto.email,
        isDefault: dto.isDefault ?? count === 0,
        delhiverySynced,
        delhiveryRaw: delhiveryRaw as object | undefined,
      },
    });
    return { location };
  }

  async updatePickupLocation(
    id: string,
    dto: Partial<{
      name: string;
      phone: string;
      address: string;
      city: string;
      state: string;
      pincode: string;
      country: string;
      contactPerson: string;
      email: string;
      isDefault: boolean;
      active: boolean;
    }>,
  ) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storePickupLocation.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Pickup location not found');

    if (dto.isDefault) {
      await this.prisma.storePickupLocation.updateMany({
        where: { tenantId },
        data: { isDefault: false },
      });
    }

    const location = await this.prisma.storePickupLocation.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.phone != null
          ? { phone: dto.phone.replace(/\D/g, '').slice(-10) }
          : {}),
        ...(dto.address != null ? { address: dto.address } : {}),
        ...(dto.city != null ? { city: dto.city } : {}),
        ...(dto.state != null ? { state: dto.state } : {}),
        ...(dto.pincode != null
          ? { pincode: dto.pincode.replace(/\D/g, '').slice(0, 6) }
          : {}),
        ...(dto.country != null ? { country: dto.country } : {}),
        ...(dto.contactPerson !== undefined
          ? { contactPerson: dto.contactPerson }
          : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.isDefault != null ? { isDefault: dto.isDefault } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
    });
    return { location };
  }

  async deletePickupLocation(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storePickupLocation.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Pickup location not found');
    await this.prisma.storePickupLocation.delete({ where: { id } });
    return { deleted: true };
  }

  async setDefaultPickupLocation(id: string) {
    return this.updatePickupLocation(id, { isDefault: true });
  }

  /** Try to import warehouses from Delhivery API; upsert locally. */
  async syncWarehousesFromDelhivery() {
    const tenantId = await this.tenant.getTenantId();
    const creds = await this.resolveCreds(tenantId);
    const tokenCheck = await this.delhivery.validateToken(creds);
    if (!tokenCheck.valid) {
      throw new BadRequestException(
        'Delhivery API token invalid or pincode API unreachable — check token and mode (Production vs Staging)',
      );
    }

    const listed = await this.delhivery.listClientWarehouses(creds);
    if (!listed.warehouses.length) {
      return {
        imported: 0,
        tokenValid: true,
        message:
          'Token works, but Delhivery does not expose warehouse list via API. Add your warehouse name exactly as shown in Delhivery One → check "Already registered in Delhivery".',
        locations: await this.prisma.storePickupLocation.findMany({
          where: { tenantId },
          orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
        }),
      };
    }

    const count = await this.prisma.storePickupLocation.count({ where: { tenantId } });
    let imported = 0;
    for (const [idx, wh] of listed.warehouses.entries()) {
      const existing = await this.prisma.storePickupLocation.findFirst({
        where: { tenantId, name: wh.name },
      });
      if (existing) {
        await this.prisma.storePickupLocation.update({
          where: { id: existing.id },
          data: {
            phone: wh.phone,
            address: wh.address,
            city: wh.city,
            state: wh.state,
            pincode: wh.pin,
            delhiverySynced: true,
            delhiveryRaw: listed.raw as object | undefined,
          },
        });
        continue;
      }
      await this.prisma.storePickupLocation.create({
        data: {
          tenantId,
          name: wh.name,
          phone: wh.phone,
          address: wh.address,
          city: wh.city,
          state: wh.state,
          pincode: wh.pin,
          country: wh.country || 'India',
          isDefault: count + imported === 0 && idx === 0,
          delhiverySynced: true,
          delhiveryRaw: listed.raw as object | undefined,
        },
      });
      imported += 1;
    }

    const locations = await this.prisma.storePickupLocation.findMany({
      where: { tenantId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return {
      imported,
      tokenValid: true,
      message:
        imported > 0
          ? `Imported ${imported} warehouse(s) from Delhivery`
          : 'Warehouses already up to date',
      locations,
      source: listed.source,
    };
  }

  async verifyDelhiveryConnection() {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    const hasToken = Boolean(settings?.delhiveryApiToken);
    if (!hasToken) {
      return {
        valid: false,
        saved: false,
        message: 'No API token saved yet — paste token and click Update token only.',
      };
    }
    const creds = await this.resolveCreds(tenantId);
    const check = await this.delhivery.validateToken(creds);
    return {
      ...check,
      saved: true,
      tokenLength: creds.token.length,
    };
  }

  // ── Manifest shipment ─────────────────────────────────

  computePackageFromItems(
    items: Array<{
      quantity: number;
      product: {
        weight: unknown;
        unit: string | null;
        lengthCm: unknown;
        widthCm: unknown;
        heightCm: unknown;
      } | null;
    }>,
  ): PackageEstimate {
    let totalWeightKg = 0;
    let maxL = 0;
    let maxW = 0;
    let maxH = 0;
    let qty = 0;
    for (const item of items) {
      qty += item.quantity;
      const p = item.product;
      const dead = toWeightKg(
        p?.weight != null ? Number(p.weight) : null,
        p?.unit,
      );
      const vol = volumetricWeightKg(
        p?.lengthCm != null ? Number(p.lengthCm) : null,
        p?.widthCm != null ? Number(p.widthCm) : null,
        p?.heightCm != null ? Number(p.heightCm) : null,
      );
      totalWeightKg += Math.max(dead, vol) * item.quantity;
      maxL = Math.max(maxL, Number(p?.lengthCm ?? 10));
      maxW = Math.max(maxW, Number(p?.widthCm ?? 10));
      maxH = Math.max(maxH, Number(p?.heightCm ?? 10));
    }
    if (totalWeightKg <= 0) totalWeightKg = 0.5;
    return {
      weightKg: Math.round(totalWeightKg * 100) / 100,
      lengthCm: Math.max(10, Math.round(maxL)),
      widthCm: Math.max(10, Math.round(maxW)),
      heightCm: Math.max(10, Math.round(maxH)),
      quantity: Math.max(1, qty),
    };
  }

  async estimateShipment(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: { include: { product: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');

    const pkg = this.computePackageFromItems(order.items);
    const savedPkg = {
      weightKg:
        order.packageWeightKg != null ? Number(order.packageWeightKg) : pkg.weightKg,
      lengthCm:
        order.packageLengthCm != null ? Number(order.packageLengthCm) : pkg.lengthCm,
      widthCm:
        order.packageWidthCm != null ? Number(order.packageWidthCm) : pkg.widthCm,
      heightCm:
        order.packageHeightCm != null ? Number(order.packageHeightCm) : pkg.heightCm,
      quantity: pkg.quantity,
      fromSaved: Boolean(order.packageWeightKg),
    };
    const locations = await this.prisma.storePickupLocation.findMany({
      where: { tenantId, active: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });

    let serviceability: Awaited<
      ReturnType<DelhiveryClient['checkPincode']>
    > | null = null;
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    if (settings?.delhiveryEnabled && order.shippingPincode) {
      try {
        const creds = await this.resolveCreds(tenantId);
        serviceability = await this.delhivery.checkPincode(
          creds,
          order.shippingPincode,
        );
      } catch {
        /* token missing */
      }
    }

    return {
      package: savedPkg,
      estimatedFromProducts: pkg,
      pickupLocations: locations,
      serviceability,
      paymentMode:
        order.paymentStatus === StorePaymentStatus.PAID ? 'Prepaid' : 'COD',
    };
  }

  async shipOrder(orderId: string, dto: ShipDelhiveryDto = {}) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: { include: { product: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.delhiveryWaybill) {
      return {
        alreadyShipped: true,
        waybill: order.delhiveryWaybill,
        trackingUrl: order.trackingUrl,
      };
    }
    if (
      order.status === StoreOrderStatus.CANCELLED ||
      order.status === StoreOrderStatus.DELIVERED
    ) {
      throw new BadRequestException(`Cannot ship order in status ${order.status}`);
    }

    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    if (!canManifestDelhivery(order, Boolean(settings?.codEnabled))) {
      throw new BadRequestException(
        'Payment must be PAID (or COD prepay received) before creating Delhivery shipment',
      );
    }
    if (!settings?.delhiveryEnabled) {
      throw new BadRequestException('Enable Delhivery in Settings first');
    }

    const pickup = dto.pickupLocationId
      ? await this.prisma.storePickupLocation.findFirst({
          where: { id: dto.pickupLocationId, tenantId, active: true },
        })
      : null;
    let pickupResolved =
      pickup ||
      (await this.suppliers.resolvePickupForOrder(orderId, tenantId)) ||
      (await this.prisma.storePickupLocation.findFirst({
        where: { tenantId, active: true, isDefault: true },
      })) ||
      (await this.prisma.storePickupLocation.findFirst({
        where: { tenantId, active: true },
        orderBy: { createdAt: 'asc' },
      }));

    if (!pickupResolved) {
      throw new BadRequestException(
        'Add a default pickup location in Settings → Delhivery → Locations',
      );
    }

    const creds = await this.resolveCreds(tenantId);
    const svc = await this.delhivery.checkPincode(
      creds,
      order.shippingPincode,
    );
    if (!svc.checkFailed && !svc.serviceable) {
      throw new BadRequestException(
        `Pincode ${order.shippingPincode} is not serviceable by Delhivery`,
      );
    }

    let totalWeightKg = 0;
    let maxL = 0;
    let maxW = 0;
    let maxH = 0;
    let qty = 0;
    const descParts: string[] = [];
    const pkgEstimate = this.computePackageFromItems(order.items);
    const savedWeight =
      order.packageWeightKg != null ? Number(order.packageWeightKg) : null;
    const savedL =
      order.packageLengthCm != null ? Number(order.packageLengthCm) : null;
    const savedW =
      order.packageWidthCm != null ? Number(order.packageWidthCm) : null;
    const savedH =
      order.packageHeightCm != null ? Number(order.packageHeightCm) : null;
    for (const item of order.items) {
      qty += item.quantity;
      descParts.push(`${item.name} x${item.quantity}`);
    }
    totalWeightKg = dto.weightKg ?? savedWeight ?? pkgEstimate.weightKg;
    maxL = dto.lengthCm ?? savedL ?? pkgEstimate.lengthCm;
    maxW = dto.widthCm ?? savedW ?? pkgEstimate.widthCm;
    maxH = dto.heightCm ?? savedH ?? pkgEstimate.heightCm;
    if (totalWeightKg <= 0) totalWeightKg = 0.5;

    const codManifestCod =
      settings.codEnabled &&
      order.paymentMethod === 'COD' &&
      order.paymentStatus === StorePaymentStatus.PENDING &&
      Number(order.codPrepayRequired ?? 0) === 0;
    const isCod =
      settings.codEnabled &&
      order.paymentMethod === 'COD' &&
      (order.paymentStatus === StorePaymentStatus.PARTIAL || codManifestCod);
    const paymentMode = isCod ? 'COD' : 'Prepaid';
    const codAmount = isCod
      ? Math.max(
          0,
          Math.round(
            (Number(order.total) - Number(order.codPrepaidAmount ?? 0)) * 100,
          ) / 100,
        )
      : undefined;

    const result = await this.delhivery.createShipment(creds, {
      orderId: order.orderNumber,
      paymentMode,
      codAmount: isCod ? codAmount : undefined,
      name: order.customerName,
      phone: order.customerPhone,
      address: order.shippingAddress,
      city: order.shippingCity,
      state: order.shippingState,
      pin: order.shippingPincode,
      productsDesc: descParts.join(', ').slice(0, 200),
      totalAmount: Number(order.total),
      quantity: Math.max(1, qty),
      weightKg: totalWeightKg,
      lengthCm: maxL || 10,
      widthCm: maxW || 10,
      heightCm: maxH || 10,
      pickupLocationName: pickupResolved.name,
      sellerGstTin: settings.gstin || undefined,
      hsnCode: '9988',
      shippingMode: dto.shippingMode || 'Surface',
    });

    if (!result.ok || !result.waybill) {
      throw new BadRequestException(
        `Delhivery manifestation failed: ${JSON.stringify(result.raw).slice(0, 400)}`,
      );
    }

    const updated = await this.prisma.storeOrder.update({
      where: { id: order.id },
      data: {
        delhiveryWaybill: result.waybill,
        delhiveryStatus: 'Manifested',
        trackingNumber: result.waybill,
        trackingUrl: result.trackingUrl,
        pickupLocationId: pickupResolved.id,
        packageWeightKg: totalWeightKg,
        packageLengthCm: maxL,
        packageWidthCm: maxW,
        packageHeightCm: maxH,
      },
    });

    return {
      waybill: result.waybill,
      trackingUrl: result.trackingUrl,
      order: updated,
      package: {
        weightKg: totalWeightKg,
        lengthCm: maxL,
        widthCm: maxW,
        heightCm: maxH,
      },
      raw: result.raw,
    };
  }

  /**
   * After online payment, create Delhivery waybill automatically when enabled.
   * Best-effort — payment must not fail if Delhivery is down.
   */
  async autoManifestPaidOrder(orderId: string): Promise<{
    waybill: string | null;
    trackingUrl: string | null;
  } | null> {
    try {
      const tenantId = await this.tenant.getTenantId();
      const settings = await this.prisma.storeSettings.findUnique({
        where: { tenantId },
        select: { delhiveryEnabled: true },
      });
      if (!settings?.delhiveryEnabled) return null;

      const order = await this.prisma.storeOrder.findFirst({
        where: { id: orderId, tenantId },
        select: {
          paymentStatus: true,
          delhiveryWaybill: true,
          trackingNumber: true,
          trackingUrl: true,
        },
      });
      if (!order || order.paymentStatus !== StorePaymentStatus.PAID) return null;

      const existing = order.delhiveryWaybill || order.trackingNumber;
      if (existing) {
        return {
          waybill: existing,
          trackingUrl:
            order.trackingUrl ||
            `https://www.delhivery.com/track/package/${existing}`,
        };
      }

      const result = await this.shipOrder(orderId);
      return {
        waybill: result.waybill ?? null,
        trackingUrl: result.trackingUrl ?? null,
      };
    } catch (e) {
      this.logger.warn(
        `Auto Delhivery manifest skipped for order ${orderId}: ${String(e)}`,
      );
      return null;
    }
  }

  /**
   * One admin action: create Delhivery AWB (if needed), request pickup, refresh tracking.
   */
  async fulfillDelhiveryOrder(orderId: string, dto: ShipDelhiveryDto = {}) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: { codEnabled: true },
    });
    if (!canManifestDelhivery(order, Boolean(settings?.codEnabled))) {
      throw new BadRequestException(
        'Payment must be PAID (or COD prepay received) before creating Delhivery shipment',
      );
    }

    let created = false;
    let pickupRequest: unknown = null;

    if (!order.delhiveryWaybill && !order.trackingNumber) {
      const ship = await this.shipOrder(orderId, dto);
      created = !ship.alreadyShipped;
      try {
        pickupRequest = await this.requestPickup(orderId);
      } catch (e) {
        this.logger.warn(`Pickup request after ship skipped: ${String(e)}`);
      }
    } else {
      try {
        pickupRequest = await this.requestPickup(orderId);
      } catch (e) {
        this.logger.warn(`Pickup re-request skipped: ${String(e)}`);
      }
    }

    let tracking: Awaited<ReturnType<typeof this.refreshTracking>> | null = null;
    try {
      tracking = await this.refreshTracking(orderId);
    } catch (e) {
      this.logger.warn(`Tracking refresh skipped: ${String(e)}`);
    }

    const fresh = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: true },
    });
    if (!fresh) throw new NotFoundException('Order not found');

    const waybill = fresh.delhiveryWaybill ?? fresh.trackingNumber;
    return {
      created,
      alreadyShipped: Boolean(!created && waybill),
      waybill,
      trackingUrl:
        fresh.trackingUrl ||
        (waybill ? `https://www.delhivery.com/track/package/${waybill}` : null),
      delhiveryStatus: fresh.delhiveryStatus,
      orderStatus: fresh.status,
      pickupRequested: Boolean(pickupRequest),
      tracking,
      order: mapOrder(fresh),
    };
  }

  private notifyShippedWhatsApp(
    tenantId: string,
    order: {
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      total: unknown;
      trackingNumber?: string | null;
      trackingUrl?: string | null;
    },
  ) {
    void this.orderWhatsApp.notify(tenantId, order, 'shipped').catch(() => undefined);
  }

  async getShippingLabel(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    const waybill = order.delhiveryWaybill || order.trackingNumber;
    if (!waybill) {
      throw new BadRequestException('Ship via Delhivery first to get a waybill');
    }

    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    const creds = await this.resolveCreds(tenantId);

    let packing: Awaited<ReturnType<DelhiveryClient['packingSlip']>> | null =
      null;
    try {
      packing = await this.delhivery.packingSlip(creds, waybill, true);
      if (!packing.ok || (!packing.pdfBase64 && !packing.raw)) {
        packing = await this.delhivery.packingSlip(creds, waybill, false);
      }
    } catch (e) {
      this.logger.warn(`Packing slip fetch failed: ${String(e)}`);
    }

    const slip =
      packing?.raw && typeof packing.raw === 'object'
        ? ((packing.raw.packages as unknown[])?.[0] as
            | Record<string, unknown>
            | undefined) ||
          ((packing.raw.Packages as unknown[])?.[0] as
            | Record<string, unknown>
            | undefined) ||
          packing.raw
        : null;

    const html = this.buildLabelHtml({
      order,
      waybill,
      storeName: settings?.brandName || settings?.storeName || 'Store',
      gstin: settings?.gstin || null,
      slip,
    });

    return {
      waybill,
      trackingUrl:
        order.trackingUrl ||
        `https://www.delhivery.com/track/package/${waybill}`,
      pdfBase64: packing?.pdfBase64 ?? null,
      contentType: packing?.pdfBase64
        ? packing.contentType
        : 'text/html; charset=utf-8',
      html,
      packingSlip: packing?.raw ?? null,
    };
  }

  async refreshTracking(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');
    const waybill = order.delhiveryWaybill || order.trackingNumber;
    if (!waybill) throw new BadRequestException('No waybill on this order');

    const creds = await this.resolveCreds(tenantId);
    const tracked = await this.delhivery.track(creds, waybill);
    const updated = await this.applyCourierStatus(order, waybill, tracked.status);

    return {
      waybill,
      status: tracked.status,
      orderStatus: updated.status,
      raw: tracked.raw,
    };
  }

  async cancelDelhiveryShipment(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');
    const waybill = order.delhiveryWaybill || order.trackingNumber;
    if (!waybill) {
      return { cancelled: false, reason: 'no waybill' };
    }
    const creds = await this.resolveCreds(tenantId);
    const result = await this.delhivery.cancelShipment(creds, waybill);
    if (result.ok) {
      await this.prisma.storeOrder.update({
        where: { id: order.id },
        data: { delhiveryStatus: 'Cancelled' },
      });
    }
    return { cancelled: result.ok, waybill, raw: result.raw };
  }

  async requestPickup(orderId?: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = orderId
      ? await this.prisma.storeOrder.findFirst({
          where: { id: orderId, tenantId },
          include: { items: true },
        })
      : null;
    const pickup =
      (order?.pickupLocationId
        ? await this.prisma.storePickupLocation.findFirst({
            where: { id: order.pickupLocationId, tenantId, active: true },
          })
        : null) ||
      (await this.prisma.storePickupLocation.findFirst({
        where: { tenantId, active: true },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      }));
    if (!pickup) {
      throw new BadRequestException('Add a pickup location first');
    }
    if (order && !order.delhiveryWaybill && !order.trackingNumber) {
      throw new BadRequestException('Create Delhivery shipment (AWB) before requesting pickup');
    }
    const creds = await this.resolveCreds(tenantId);
    let count = 1;
    if (order) {
      count = Math.max(1, order.items.reduce((n, i) => n + i.quantity, 0));
    }
    const pickupRequest = await this.delhivery.createPickupRequest(creds, {
      pickupLocationName: pickup.name,
      expectedPackageCount: count,
    });
    if (order) {
      const updated = await this.prisma.storeOrder.update({
        where: { id: order.id },
        data: {
          delhiveryStatus: 'Pickup Requested',
          status: StoreOrderStatus.SHIPPED,
        },
      });
      this.notifyShippedWhatsApp(tenantId, updated);
    }
    return pickupRequest;
  }

  private buildLabelHtml(params: {
    order: {
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      shippingAddress: string;
      shippingCity: string;
      shippingState: string;
      shippingPincode: string;
      paymentStatus: string;
      total: unknown;
      items: Array<{ name: string; quantity: number }>;
    };
    waybill: string;
    storeName: string;
    gstin: string | null;
    slip: Record<string, unknown> | null;
  }) {
    const { order, waybill, storeName, gstin, slip } = params;
    const barcodeValue = String(slip?.barcode || slip?.oid || waybill);
    const dest = [
      order.customerName,
      order.shippingAddress,
      `${order.shippingCity}, ${order.shippingState} ${order.shippingPincode}`,
      `Ph: ${order.customerPhone}`,
    ].join('<br/>');
    const items = order.items
      .map((i) => `${escapeHtml(i.name)} × ${i.quantity}`)
      .join(', ');
    const pay =
      order.paymentStatus === 'PAID' ? 'PREPAID' : 'COD / PENDING';

    return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/>
<title>Label ${escapeHtml(waybill)}</title>
<style>
  @page { size: 4in 6in; margin: 0.2in; }
  body { font-family: ui-sans-serif, system-ui, sans-serif; color: #111; margin: 0; }
  .sheet { border: 2px solid #111; padding: 12px; max-width: 4in; }
  h1 { font-size: 14px; margin: 0 0 8px; }
  .wb { font-size: 22px; font-weight: 800; letter-spacing: 0.04em; }
  .meta { font-size: 11px; line-height: 1.35; margin-top: 8px; }
  .box { border-top: 1px dashed #333; margin-top: 10px; padding-top: 8px; }
  .row { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; }
  @media print { .noprint { display: none; } body { margin: 0; } }
</style></head>
<body>
  <p class="noprint" style="padding:12px">
    <button onclick="window.print()">Print label</button>
  </p>
  <div class="sheet">
    <h1>${escapeHtml(storeName)}</h1>
    <div class="wb">${escapeHtml(waybill)}</div>
    <div class="meta">Order #${escapeHtml(order.orderNumber)} · ${escapeHtml(pay)}</div>
    <div class="box meta"><strong>Ship to</strong><br/>${dest}</div>
    <div class="box meta"><strong>Items</strong><br/>${items || '—'}</div>
    <div class="box row">
      <span>Total ₹${Number(order.total).toFixed(2)}</span>
      <span>${gstin ? `GSTIN ${escapeHtml(gstin)}` : ''}</span>
    </div>
    <div class="box meta">Barcode ref: ${escapeHtml(barcodeValue)}</div>
  </div>
  <script>window.addEventListener('load',()=>{ setTimeout(()=>window.print(), 300); });</script>
</body></html>`;
  }

  /** Store raw courier status and move the order through the lifecycle (never backwards). */
  private async applyCourierStatus(
    order: { id: string; tenantId: string; trackingUrl: string | null; delhiveryStatus: string | null; notes: string | null },
    waybill: string,
    statusRaw: string,
    statusType?: string,
  ) {
    await this.prisma.storeOrder.update({
      where: { id: order.id },
      data: {
        delhiveryStatus: (statusRaw || order.delhiveryStatus || '').slice(0, 50) || null,
        trackingUrl: order.trackingUrl || `https://www.delhivery.com/track/package/${waybill}`,
      },
    });
    const effect = mapDelhiveryStatus(statusRaw, statusType);
    if (effect === 'shipped') {
      await this.lifecycle.markShipped(order.id, order.tenantId, { trackingNumber: waybill });
    } else if (effect === 'delivered') {
      await this.lifecycle.markDelivered(order.id, order.tenantId);
    } else if (effect === 'returned') {
      await this.lifecycle.cancel(order.id, order.tenantId, {
        reason: `Returned to origin by Delhivery (${statusRaw})`,
      });
    }
    return this.prisma.storeOrder.findFirstOrThrow({ where: { id: order.id } });
  }

  async handleWebhook(payload: Record<string, unknown>, secretHeader?: string) {
    // Delhivery pushes varied shapes — support common AWB + status fields
    const waybill = String(
      payload.waybill ||
        (payload.Shipment as Record<string, unknown> | undefined)?.AWB ||
        payload.AWB ||
        payload.wbns ||
        '',
    ).trim();
    if (!waybill) {
      return { ignored: true, reason: 'no waybill' };
    }

    const order = await this.prisma.storeOrder.findFirst({
      where: {
        OR: [{ delhiveryWaybill: waybill }, { trackingNumber: waybill }],
      },
    });
    if (!order) return { ignored: true, reason: 'order not found' };

    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId: order.tenantId },
    });
    const expected =
      settings?.delhiveryWebhookSecret ||
      this.config.get<string>('DELHIVERY_WEBHOOK_SECRET') ||
      '';
    if (expected && secretHeader && secretHeader !== expected) {
      throw new BadRequestException('Invalid webhook secret');
    }

    const shipment = payload.Shipment as Record<string, unknown> | undefined;
    const nestedStatus = shipment?.Status;
    const statusRaw = String(
      payload.Status ||
        payload.status ||
        (typeof nestedStatus === 'object' && nestedStatus
          ? (nestedStatus as Record<string, unknown>).Status
          : nestedStatus) ||
        payload.ScanType ||
        '',
    );
    const statusType =
      typeof nestedStatus === 'object' && nestedStatus
        ? String((nestedStatus as Record<string, unknown>).StatusType ?? '')
        : String(payload.StatusType ?? '');
    await this.applyCourierStatus(order, waybill, statusRaw, statusType);

    return { ok: true, orderId: order.id, waybill, status: statusRaw };
  }
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Delhivery scan → order effect.
 * StatusType: UD = forward (undelivered yet), DL = delivered (forward) / returned (RTO),
 * RT = return in progress, PP/PU = pickup. "Not Delivered"/NDR stays shipped.
 */
export function mapDelhiveryStatus(
  statusRaw: string,
  statusType?: string,
): 'none' | 'shipped' | 'delivered' | 'returned' {
  const st = (statusRaw || '').toUpperCase().trim();
  const type = (statusType || '').toUpperCase().trim();
  const isReturn = type === 'RT' || st.includes('RTO') || st.includes('DTO') || st.includes('RETURN');
  if (type === 'DL' || st === 'DELIVERED') {
    return isReturn ? 'returned' : 'delivered';
  }
  if (isReturn) return 'none'; // return in transit — order stays shipped until it reaches us
  if (st.includes('NOT DELIVERED') || st.includes('UNDELIVERED') || st.includes('NDR')) return 'shipped';
  if (st.includes('MANIFEST') || st.includes('NOT PICKED') || st.includes('CANCEL') || st === 'OPEN') {
    return 'none';
  }
  if (
    st.includes('IN TRANSIT') ||
    st.includes('DISPATCH') ||
    st.includes('OFD') ||
    st.includes('OUT FOR DELIVERY') ||
    st.includes('PICKED') ||
    st === 'PENDING' ||
    st.includes('SHIPPED') ||
    type === 'UD'
  ) {
    return 'shipped';
  }
  return 'none';
}
