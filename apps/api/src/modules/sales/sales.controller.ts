import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse, ApiCreatedResponse, ApiQuery } from '@nestjs/swagger';
import { SalesService } from './sales.service';
import { CreateSalesInvoiceDto } from './dto/create-sales-invoice.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';

@ApiTags('Sales')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post('invoices')
  @RequirePermissions('sales.invoice.create')
  @ApiOperation({
    summary: 'Save sales invoice (voice / barcode / counter)',
    description:
      'Confirms a billing draft. Posts stock OUT per line and updates customer outstanding when customerId is set. `draftRef` enables idempotent retry from mobile offline queue.',
  })
  @ApiCreatedResponse({
    schema: {
      example: {
        invoiceId: 'uuid',
        invoiceNo: 'SI-20260628-0001',
        grandTotal: 450,
        stockPosted: true,
      },
    },
  })
  createInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateSalesInvoiceDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.salesService.createInvoice(ctx, dto, user.id);
  }

  @Get('fast-movers')
  @RequirePermissions('sales.invoice.read')
  @ApiOperation({ summary: 'Top sold variants (server-side ranking for mobile fast items)' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'days', required: false, example: 30 })
  @ApiOkResponse({ description: 'Ranked variants by quantity sold in period' })
  getFastMovers(
    @GetTenantContext() ctx: TenantContext,
    @Query('limit') limit?: string,
    @Query('days') days?: string,
  ) {
    return this.salesService.getFastMovers(
      ctx,
      limit ? Number(limit) : 20,
      days ? Number(days) : 30,
    );
  }
}
