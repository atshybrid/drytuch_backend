import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SubscriptionStatus } from '@gumasta/database';

@Injectable()
export class SubscriptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  // Plans
  findAllPlans() {
    return this.prisma.plan.findMany({
      where: this.notDeleted,
      include: { features: true },
      orderBy: { price: 'asc' },
    });
  }

  findPlanById(id: string) {
    return this.prisma.plan.findFirst({
      where: { id, ...this.notDeleted },
      include: { features: true },
    });
  }

  findPlanByCode(code: string) {
    return this.prisma.plan.findFirst({
      where: { code, ...this.notDeleted },
      include: { features: true },
    });
  }

  createPlan(data: {
    name: string;
    code: string;
    tier: 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
    price: number;
    description?: string;
    createdBy?: string;
  }) {
    return this.prisma.plan.create({ data });
  }

  updatePlan(id: string, data: Record<string, unknown>, updatedBy?: string) {
    return this.prisma.plan.update({ where: { id }, data: { ...data, updatedBy } });
  }

  upsertPlanFeature(planId: string, feature: string, value: string) {
    return this.prisma.planFeature.upsert({
      where: { planId_feature: { planId, feature } },
      update: { value },
      create: { planId, feature, value },
    });
  }

  // Subscriptions
  createSubscription(data: {
    tenantId: string;
    planId: string;
    status?: SubscriptionStatus;
    startDate: Date;
    endDate?: Date;
    createdBy?: string;
  }) {
    return this.prisma.subscription.create({ data });
  }

  findSubscriptionByTenant(tenantId: string) {
    return this.prisma.subscription.findFirst({
      where: { tenantId, ...this.notDeleted },
      include: { plan: { include: { features: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findSubscriptionById(id: string) {
    return this.prisma.subscription.findFirst({
      where: { id, ...this.notDeleted },
      include: { plan: { include: { features: true } }, tenant: true },
    });
  }

  updateSubscription(id: string, data: Record<string, unknown>, updatedBy?: string) {
    return this.prisma.subscription.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  linkTenantSubscription(tenantId: string, subscriptionId: string) {
    return this.prisma.tenant.update({
      where: { id: tenantId },
      data: { subscriptionId },
    });
  }
}
