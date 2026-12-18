import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import type { TenantContext } from '@gumasta/types';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import { PosPaymentService } from './pos-payment.service';

@ApiTags('POS Cashfree')
@Controller('pos/bills')
export class PosController {
  constructor(private readonly posPayment: PosPaymentService) {}

  @Get(':billId/payment-status')
  @RequireAnyPermissions('manufacture.branch.sales', 'manufacture.branch.manage', 'manufacture.manage')
  @ApiOperation({ summary: 'Poll Cashfree payment link / order status for a supply bill' })
  paymentStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('billId', ParseUUIDPipe) billId: string,
  ) {
    return this.posPayment.getPaymentStatus(ctx.tenantId, billId);
  }

  @Post(':billId/payment-link')
  @RequireAnyPermissions('manufacture.branch.sales', 'manufacture.branch.manage', 'manufacture.manage')
  @ApiOperation({ summary: 'Create Cashfree payment link for POS bill (notify_url → webhook)' })
  createPaymentLink(
    @GetTenantContext() ctx: TenantContext,
    @Param('billId', ParseUUIDPipe) billId: string,
  ) {
    return this.posPayment.createPaymentLinkForBill(ctx.tenantId, billId);
  }
}
