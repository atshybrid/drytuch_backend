import { Injectable, NotFoundException } from '@nestjs/common';
import { PlanFeature } from '@gumasta/database';
import { SubscriptionStatus } from '@gumasta/database';
import { SubscriptionRepository } from './repositories/subscription.repository';
import {
  CreatePlanDto,
  CreateSubscriptionDto,
  UpdateSubscriptionDto,
} from './dto/subscription.dto';

@Injectable()
export class SubscriptionService {
  constructor(private readonly subscriptionRepository: SubscriptionRepository) {}

  async getAllPlans() {
    return this.subscriptionRepository.findAllPlans();
  }

  async getPlan(id: string) {
    const plan = await this.subscriptionRepository.findPlanById(id);
    if (!plan) throw new NotFoundException('Plan not found');
    return plan;
  }

  async createPlan(dto: CreatePlanDto, createdBy?: string) {
    const plan = await this.subscriptionRepository.createPlan({
      name: dto.name,
      code: dto.code,
      tier: dto.tier,
      price: dto.price,
      description: dto.description,
      createdBy,
    });

    if (dto.features) {
      for (const feat of dto.features) {
        await this.subscriptionRepository.upsertPlanFeature(plan.id, feat.feature, feat.value);
      }
    }

    return this.subscriptionRepository.findPlanById(plan.id);
  }

  async createSubscription(dto: CreateSubscriptionDto, createdBy?: string) {
    const subscription = await this.subscriptionRepository.createSubscription({
      tenantId: dto.tenantId,
      planId: dto.planId,
      status: dto.status ?? SubscriptionStatus.TRIAL,
      startDate: new Date(dto.startDate),
      endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      createdBy,
    });

    await this.subscriptionRepository.linkTenantSubscription(dto.tenantId, subscription.id);
    return this.subscriptionRepository.findSubscriptionById(subscription.id);
  }

  async getTenantSubscription(tenantId: string) {
    const subscription = await this.subscriptionRepository.findSubscriptionByTenant(tenantId);
    if (!subscription) throw new NotFoundException('No active subscription found');
    return subscription;
  }

  async updateSubscription(id: string, dto: UpdateSubscriptionDto, updatedBy?: string) {
    const sub = await this.subscriptionRepository.findSubscriptionById(id);
    if (!sub) throw new NotFoundException('Subscription not found');

    const updateData: Record<string, unknown> = { ...dto };
    if (dto.endDate) updateData.endDate = new Date(dto.endDate);

    return this.subscriptionRepository.updateSubscription(id, updateData, updatedBy);
  }

  async checkFeatureLimit(tenantId: string, feature: string): Promise<string | null> {
    const subscription = await this.subscriptionRepository.findSubscriptionByTenant(tenantId);
    if (!subscription) return null;
    const feat = subscription.plan.features.find((f: PlanFeature) => f.feature === feature);
    return feat?.value ?? null;
  }
}
