import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AdminCouponDto, UpdateCouponDto } from '../dto/storefront.dto';
import { StorefrontTenantService } from './storefront-tenant.service';

@Injectable()
export class StoreCouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  private map(c: {
    id: string;
    code: string;
    type: string;
    value: unknown;
    minOrderAmount: unknown;
    maxDiscount: unknown;
    usageLimit: number | null;
    usedCount: number;
    startsAt: Date | null;
    endsAt: Date | null;
    active: boolean;
  }) {
    return {
      id: c.id,
      code: c.code,
      type: c.type,
      value: Number(c.value),
      minOrderAmount: c.minOrderAmount != null ? Number(c.minOrderAmount) : null,
      maxDiscount: c.maxDiscount != null ? Number(c.maxDiscount) : null,
      usageLimit: c.usageLimit,
      usedCount: c.usedCount,
      startsAt: c.startsAt?.toISOString() ?? null,
      endsAt: c.endsAt?.toISOString() ?? null,
      active: c.active,
    };
  }

  async listAdmin() {
    const tenantId = await this.tenant.getTenantId();
    const coupons = await this.prisma.storeCoupon.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return { coupons: coupons.map((c) => this.map(c)) };
  }

  async create(dto: AdminCouponDto) {
    const tenantId = await this.tenant.getTenantId();
    const code = dto.code.trim().toUpperCase();

    const existing = await this.prisma.storeCoupon.findUnique({
      where: { tenantId_code: { tenantId, code } },
    });
    if (existing) throw new BadRequestException('Coupon code already exists');

    const coupon = await this.prisma.storeCoupon.create({
      data: {
        tenantId,
        code,
        type: dto.type,
        value: dto.value,
        minOrderAmount: dto.minOrderAmount,
        maxDiscount: dto.maxDiscount,
        usageLimit: dto.usageLimit,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        active: dto.active ?? true,
      },
    });

    return { coupon: this.map(coupon) };
  }

  async update(id: string, dto: UpdateCouponDto) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeCoupon.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Coupon not found');

    if (dto.code) {
      const code = dto.code.trim().toUpperCase();
      const clash = await this.prisma.storeCoupon.findFirst({
        where: { tenantId, code, NOT: { id } },
      });
      if (clash) throw new BadRequestException('Coupon code already exists');
    }

    const coupon = await this.prisma.storeCoupon.update({
      where: { id },
      data: {
        ...(dto.code != null ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.type != null ? { type: dto.type } : {}),
        ...(dto.value != null ? { value: dto.value } : {}),
        ...(dto.minOrderAmount !== undefined
          ? { minOrderAmount: dto.minOrderAmount }
          : {}),
        ...(dto.maxDiscount !== undefined ? { maxDiscount: dto.maxDiscount } : {}),
        ...(dto.usageLimit !== undefined ? { usageLimit: dto.usageLimit } : {}),
        ...(dto.startsAt !== undefined
          ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
          : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
    });

    return { coupon: this.map(coupon) };
  }

  async remove(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const result = await this.prisma.storeCoupon.deleteMany({
      where: { id, tenantId },
    });
    if (result.count === 0) throw new NotFoundException('Coupon not found');
    return { message: 'Coupon deleted' };
  }

  /**
   * Validate coupon and return discount amount for a given subtotal.
   */
  async validate(code: string, subtotal: number) {
    const tenantId = await this.tenant.getTenantId();
    const coupon = await this.prisma.storeCoupon.findUnique({
      where: { tenantId_code: { tenantId, code: code.trim().toUpperCase() } },
    });

    if (!coupon || !coupon.active) {
      throw new BadRequestException('Invalid coupon code');
    }

    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) {
      throw new BadRequestException('Coupon is not active yet');
    }
    if (coupon.endsAt && coupon.endsAt < now) {
      throw new BadRequestException('Coupon has expired');
    }
    if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    const minOrder = coupon.minOrderAmount != null ? Number(coupon.minOrderAmount) : 0;
    if (subtotal < minOrder) {
      throw new BadRequestException(`Minimum order amount is ₹${minOrder}`);
    }

    let discount =
      coupon.type === 'PERCENT'
        ? (subtotal * Number(coupon.value)) / 100
        : Number(coupon.value);

    if (coupon.maxDiscount != null) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }
    discount = Math.min(discount, subtotal);
    discount = Math.round(discount * 100) / 100;

    return {
      valid: true,
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      discountAmount: discount,
    };
  }

  async incrementUsage(tenantId: string, code: string) {
    await this.prisma.storeCoupon.updateMany({
      where: { tenantId, code: code.toUpperCase() },
      data: { usedCount: { increment: 1 } },
    });
  }
}
