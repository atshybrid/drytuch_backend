import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { StoreOrderStatus } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CreateStoreOrderDto, TrackOrderQueryDto } from '../dto/storefront.dto';
import {
  calculateShippingFee,
  generateOrderNumber,
} from '../utils/storefront.utils';
import { StorefrontTenantService } from './storefront-tenant.service';

@Injectable()
export class StoreOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  private mapOrder(order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingState: string;
    shippingPincode: string;
    subtotal: unknown;
    shippingFee: unknown;
    total: unknown;
    createdAt: Date;
    items: Array<{
      name: string;
      price: unknown;
      quantity: number;
      image: string | null;
    }>;
  }) {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      shippingAddress: order.shippingAddress,
      shippingCity: order.shippingCity,
      shippingState: order.shippingState,
      shippingPincode: order.shippingPincode,
      subtotal: Number(order.subtotal),
      shippingFee: Number(order.shippingFee),
      total: Number(order.total),
      createdAt: order.createdAt.toISOString(),
      items: order.items.map((i) => ({
        name: i.name,
        price: Number(i.price),
        quantity: i.quantity,
        image: i.image,
      })),
    };
  }

  async create(dto: CreateStoreOrderDto) {
    const tenantId = await this.tenant.getTenantId();

    if (!dto.items?.length) {
      throw new BadRequestException('Order must have at least one item');
    }

    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.storeProduct.findMany({
      where: { tenantId, id: { in: productIds }, active: true },
      include: { category: { select: { name: true, slug: true } } },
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
      if (product.stock < item.quantity) {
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

    const shippingFee = calculateShippingFee(subtotal);
    const total = subtotal + shippingFee;
    const orderNumber = generateOrderNumber();

    const order = await this.prisma.storeOrder.create({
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
        subtotal,
        shippingFee,
        total,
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

    return { order: this.mapOrder(order) };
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

    return { order: this.mapOrder(order) };
  }

  async attachRazorpayOrderId(orderId: string, razorpayOrderId: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.prisma.storeOrder.updateMany({
      where: { id: orderId, tenantId },
      data: { razorpayOrderId },
    });
  }

  async findById(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: true },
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

  async listAdmin(status?: StoreOrderStatus) {
    const tenantId = await this.tenant.getTenantId();
    const orders = await this.prisma.storeOrder.findMany({
      where: {
        tenantId,
        ...(status ? { status } : {}),
      },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { orders: orders.map((o) => this.mapOrder(o)) };
  }

  async updateStatus(orderId: string, status: StoreOrderStatus) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!existing) throw new NotFoundException('Order not found');

    const order = await this.prisma.storeOrder.update({
      where: { id: orderId },
      data: { status },
      include: { items: true },
    });
    return { order: this.mapOrder(order) };
  }

  async markPaid(
    orderId: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
  ) {
    const tenantId = await this.tenant.getTenantId();

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.storeOrder.findFirst({
        where: { id: orderId, tenantId },
        include: { items: true },
      });

      if (!order) throw new NotFoundException('Order not found');
      if (order.paymentStatus === 'PAID') {
        return order;
      }

      for (const item of order.items) {
        const updated = await tx.storeProduct.updateMany({
          where: {
            id: item.productId,
            tenantId,
            stock: { gte: item.quantity },
          },
          data: { stock: { decrement: item.quantity } },
        });
        if (updated.count === 0) {
          throw new BadRequestException(`Stock unavailable for ${item.name}`);
        }
      }

      return tx.storeOrder.update({
        where: { id: orderId },
        data: {
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          razorpayOrderId,
          razorpayPaymentId,
          razorpaySignature,
        },
        include: { items: true },
      });
    });
  }

  async markPaymentFailed(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.prisma.storeOrder.updateMany({
      where: { id: orderId, tenantId, paymentStatus: 'PENDING' },
      data: { paymentStatus: 'FAILED' },
    });
  }

  async markRefunded(orderId: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.prisma.storeOrder.updateMany({
      where: { id: orderId, tenantId },
      data: { paymentStatus: 'REFUNDED', status: 'CANCELLED' },
    });
  }
}
