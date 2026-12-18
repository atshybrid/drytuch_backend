import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorefrontTenantService } from './storefront-tenant.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';

export type SupplierJwtPayload = {
  type: 'STORE_SUPPLIER';
  supplierId: string;
  tenantId: string;
  mobile: string;
};

@Injectable()
export class StoreSupplierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly jwt: JwtService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  private normalizeMobile(m: string) {
    return m.replace(/\D/g, '').slice(-10);
  }

  mapSupplier(row: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    pickupLocationId: string | null;
    loginMobile: string | null;
    notifyWhatsApp: boolean;
    notes: string | null;
    active: boolean;
    pickupLocation?: {
      id: string;
      name: string;
      city: string;
      pincode: string;
    } | null;
    _count?: { products: number };
  }) {
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      pickupLocationId: row.pickupLocationId,
      loginMobile: row.loginMobile ?? row.phone,
      notifyWhatsApp: row.notifyWhatsApp,
      notes: row.notes,
      active: row.active,
      pickupLocation: row.pickupLocation ?? null,
      productCount: row._count?.products ?? 0,
      hasLogin: Boolean(row.loginMobile || row.phone),
    };
  }

  async listSuppliers() {
    const tenantId = await this.tenant.getTenantId();
    const rows = await this.prisma.storeSupplier.findMany({
      where: { tenantId },
      include: {
        pickupLocation: { select: { id: true, name: true, city: true, pincode: true } },
        _count: { select: { products: true } },
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return { suppliers: rows.map((r) => this.mapSupplier(r)) };
  }

  async createSupplier(dto: {
    name: string;
    phone: string;
    email?: string;
    pickupLocationId?: string | null;
    loginMobile?: string;
    loginPin?: string;
    notifyWhatsApp?: boolean;
    notes?: string;
    active?: boolean;
  }) {
    const tenantId = await this.tenant.getTenantId();
    const phone = this.normalizeMobile(dto.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      throw new BadRequestException('Valid 10-digit phone required');
    }
    if (dto.pickupLocationId) {
      const loc = await this.prisma.storePickupLocation.findFirst({
        where: { id: dto.pickupLocationId, tenantId },
      });
      if (!loc) throw new BadRequestException('Pickup location not found');
    }
    let loginPinHash: string | undefined;
    if (dto.loginPin?.trim()) {
      if (!/^\d{4,6}$/.test(dto.loginPin.trim())) {
        throw new BadRequestException('Login PIN must be 4–6 digits');
      }
      loginPinHash = await bcrypt.hash(dto.loginPin.trim(), 12);
    }
    const loginMobile = dto.loginMobile
      ? this.normalizeMobile(dto.loginMobile)
      : phone;

    const row = await this.prisma.storeSupplier.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        phone,
        email: dto.email?.trim() || null,
        pickupLocationId: dto.pickupLocationId || null,
        loginMobile,
        loginPinHash: loginPinHash ?? null,
        notifyWhatsApp: dto.notifyWhatsApp !== false,
        notes: dto.notes?.trim() || null,
        active: dto.active !== false,
      },
      include: {
        pickupLocation: { select: { id: true, name: true, city: true, pincode: true } },
        _count: { select: { products: true } },
      },
    });
    return { supplier: this.mapSupplier(row) };
  }

  async updateSupplier(
    id: string,
    dto: Partial<{
      name: string;
      phone: string;
      email: string;
      pickupLocationId: string | null;
      loginMobile: string;
      loginPin: string;
      notifyWhatsApp: boolean;
      notes: string;
      active: boolean;
    }>,
  ) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeSupplier.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Supplier not found');

    let loginPinHash: string | undefined;
    if (dto.loginPin?.trim()) {
      if (!/^\d{4,6}$/.test(dto.loginPin.trim())) {
        throw new BadRequestException('Login PIN must be 4–6 digits');
      }
      loginPinHash = await bcrypt.hash(dto.loginPin.trim(), 12);
    }

    const row = await this.prisma.storeSupplier.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.phone != null ? { phone: this.normalizeMobile(dto.phone) } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.trim() || null } : {}),
        ...(dto.pickupLocationId !== undefined
          ? { pickupLocationId: dto.pickupLocationId }
          : {}),
        ...(dto.loginMobile != null
          ? { loginMobile: this.normalizeMobile(dto.loginMobile) }
          : {}),
        ...(loginPinHash ? { loginPinHash } : {}),
        ...(dto.notifyWhatsApp != null ? { notifyWhatsApp: dto.notifyWhatsApp } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
      include: {
        pickupLocation: { select: { id: true, name: true, city: true, pincode: true } },
        _count: { select: { products: true } },
      },
    });
    return { supplier: this.mapSupplier(row) };
  }

  async deleteSupplier(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeSupplier.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Supplier not found');
    await this.prisma.storeProduct.updateMany({
      where: { supplierId: id, tenantId },
      data: { supplierId: null, fulfillmentType: 'INVENTORY' },
    });
    await this.prisma.storeSupplier.delete({ where: { id } });
    return { deleted: true };
  }

  async login(mobile: string, mpin: string) {
    const tenantId = await this.tenant.getTenantId();
    const m = this.normalizeMobile(mobile);
    const supplier = await this.prisma.storeSupplier.findFirst({
      where: {
        tenantId,
        active: true,
        OR: [{ loginMobile: m }, { phone: m }],
      },
    });
    if (!supplier?.loginPinHash) {
      throw new UnauthorizedException('Supplier login not configured');
    }
    const ok = await bcrypt.compare(mpin, supplier.loginPinHash);
    if (!ok) throw new UnauthorizedException('Invalid mobile or PIN');

    const payload: SupplierJwtPayload = {
      type: 'STORE_SUPPLIER',
      supplierId: supplier.id,
      tenantId,
      mobile: m,
    };
    const token = this.jwt.sign(payload, { expiresIn: '30d' });
    return {
      token,
      supplier: { id: supplier.id, name: supplier.name, phone: supplier.phone },
    };
  }

  async listOrdersForSupplier(supplierId: string, tenantId: string) {
    const products = await this.prisma.storeProduct.findMany({
      where: { tenantId, supplierId, fulfillmentType: 'DROPSHIP' },
      select: { id: true },
    });
    const productIds = products.map((p) => p.id);
    if (!productIds.length) return { orders: [] };

    const orders = await this.prisma.storeOrder.findMany({
      where: {
        tenantId,
        paymentStatus: 'PAID',
        items: { some: { productId: { in: productIds } } },
      },
      include: {
        items: {
          where: { productId: { in: productIds } },
          include: {
            product: {
              select: {
                costPrice: true,
                fulfillmentType: true,
                supplierId: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      orders: orders.map((o) => {
        const lines = o.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          sellPrice: Number(i.price),
          supplierPrice: i.product?.costPrice != null ? Number(i.product.costPrice) : null,
          lineTotal: Number(i.price) * i.quantity,
        }));
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          paymentStatus: o.paymentStatus,
          customerName: o.customerName,
          customerPhone: o.customerPhone,
          total: Number(o.total),
          createdAt: o.createdAt.toISOString(),
          supplierLines: lines,
          supplierTotal: lines.reduce((s, l) => s + l.lineTotal, 0),
          shipTo: `${o.shippingAddress}, ${o.shippingCity}, ${o.shippingState} ${o.shippingPincode}`,
        };
      }),
    };
  }

  async notifySuppliersForOrder(
    tenantId: string,
    order: {
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      shippingAddress: string;
      shippingCity: string;
      shippingState: string;
      shippingPincode: string;
      total: unknown;
      items: Array<{ productId: string; name: string; quantity: number; price: unknown }>;
    },
  ) {
    const productIds = order.items.map((i) => i.productId);
    const products = await this.prisma.storeProduct.findMany({
      where: {
        tenantId,
        id: { in: productIds },
        fulfillmentType: 'DROPSHIP',
        supplierId: { not: null },
      },
      include: { supplier: true },
    });
    if (!products.length) return;

    const store = await this.prisma.storeSettings.findUnique({ where: { tenantId } });
    const storeName = store?.brandName || store?.storeName || 'Store';
    const creds = await this.whatsapp.resolveStoreCreds(tenantId);
    if (!creds) return;

    const bySupplier = new Map<
      string,
      { supplier: (typeof products)[0]['supplier']; lines: typeof order.items }
    >();
    for (const p of products) {
      if (!p.supplier?.notifyWhatsApp || !p.supplierId) continue;
      const lines = order.items.filter((i) => i.productId === p.id);
      if (!lines.length) continue;
      const bucket = bySupplier.get(p.supplierId) ?? {
        supplier: p.supplier,
        lines: [],
      };
      bucket.lines.push(...lines);
      bySupplier.set(p.supplierId, bucket);
    }

    for (const { supplier, lines } of bySupplier.values()) {
      if (!supplier) continue;
      const detail = lines
        .map((l) => `${l.name} ×${l.quantity}`)
        .join(', ');
      const shipTo = `${order.shippingAddress}, ${order.shippingCity} ${order.shippingPincode}`;
      const fallback = `New dropship order ${order.orderNumber} for ${supplier.name} from ${storeName}.\nItems: ${detail}\nShip to: ${order.customerName}, ${shipTo}\nCustomer ph: ${order.customerPhone}\nPack & handover to Delhivery pickup.`;
      await this.whatsapp.sendTemplateMessage({
        creds,
        to: supplier.phone,
        key: 'order_confirm',
        params: [supplier.name, order.orderNumber, storeName, String(order.total)],
        fallbackText: fallback,
      });
    }
  }

  /** Resolve Delhivery pickup for an order (first dropship supplier with pickup). */
  async resolvePickupForOrder(orderId: string, tenantId: string) {
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: {
        items: {
          include: {
            product: {
              include: {
                supplier: { include: { pickupLocation: true } },
              },
            },
          },
        },
      },
    });
    if (!order) return null;

    for (const item of order.items) {
      const p = item.product;
      if (p?.fulfillmentType !== 'DROPSHIP' || !p.supplier?.pickupLocation) continue;
      return p.supplier.pickupLocation;
    }
    return null;
  }

  isDropshipProduct(product: { fulfillmentType?: string | null }) {
    return product.fulfillmentType === 'DROPSHIP';
  }

  /** Called after payment from browser, webhook or reconcile — tenant comes from the order itself. */
  async notifyForPaidOrderId(orderId: string) {
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order || order.paymentStatus !== 'PAID') return;
    await this.notifySuppliersForOrder(order.tenantId, order);
  }
}
