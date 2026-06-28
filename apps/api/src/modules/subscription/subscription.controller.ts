import { Controller, Get, Post, Put, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SubscriptionService } from './subscription.service';
import {
  CreatePlanDto,
  CreateSubscriptionDto,
  UpdateSubscriptionDto,
} from './dto/subscription.dto';
import { RequirePermissions, Public } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Subscriptions')
@Controller('subscriptions')
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Public()
  @Get('plans')
  @ApiOperation({ summary: 'List all subscription plans (public)' })
  getPlans() {
    return this.subscriptionService.getAllPlans();
  }

  @Get('plans/:id')
  @RequirePermissions('subscription.plan.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get plan by ID' })
  getPlan(@Param('id', ParseUUIDPipe) id: string) {
    return this.subscriptionService.getPlan(id);
  }

  @Post('plans')
  @RequirePermissions('subscription.plan.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create subscription plan' })
  createPlan(@Body() dto: CreatePlanDto, @GetUser() user: AuthenticatedUser) {
    return this.subscriptionService.createPlan(dto, user.id);
  }

  @Post()
  @RequirePermissions('subscription.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create tenant subscription' })
  createSubscription(@Body() dto: CreateSubscriptionDto, @GetUser() user: AuthenticatedUser) {
    return this.subscriptionService.createSubscription(dto, user.id);
  }

  @Get('tenant/:tenantId')
  @RequirePermissions('subscription.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get tenant subscription' })
  getTenantSubscription(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return this.subscriptionService.getTenantSubscription(tenantId);
  }

  @Put(':id')
  @RequirePermissions('subscription.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update subscription' })
  updateSubscription(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.subscriptionService.updateSubscription(id, dto, user.id);
  }
}
