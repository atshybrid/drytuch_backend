import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import {
  CreateProductGstClassificationDto,
  CreatePurchaseGstInvoiceDto,
  PreviewPurchaseGstDto,
  PurchaseRegisterQueryDto,
  UpdateProductGstClassificationDto,
} from './dto/purchase-gst.dto';
import { ProductGstConfigService } from './product-gst-config.service';
import { PurchaseGstRegisterService } from './purchase-gst-register.service';
import { PurchaseGstService } from './purchase-gst.service';

@ApiTags('Purchase GST')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('purchase-gst')
export class PurchaseGstController {
  constructor(
    private readonly purchaseGst: PurchaseGstService,
    private readonly register: PurchaseGstRegisterService,
    private readonly productGst: ProductGstConfigService,
  ) {}

  @Post('preview')
  @RequirePermissions('manufacture.manage')
  preview(@GetTenantContext() ctx: TenantContext, @Body() dto: PreviewPurchaseGstDto) {
    return this.purchaseGst.previewPurchase(ctx, dto);
  }

  @Post('invoices')
  @RequirePermissions('manufacture.manage')
  create(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreatePurchaseGstInvoiceDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.purchaseGst.createPurchase(ctx, dto, user.id);
  }

  @Get('invoices/:id')
  @RequirePermissions('manufacture.read')
  getOne(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchaseGst.getPurchase(ctx.tenantId, id);
  }

  @Get('register')
  @RequirePermissions('manufacture.read')
  registerList(@GetTenantContext() ctx: TenantContext, @Query() query: PurchaseRegisterQueryDto) {
    return this.register.purchaseRegister(ctx.tenantId, query);
  }

  @Get('reports/ca-purchase')
  @RequirePermissions('manufacture.read')
  caReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.register.caPurchaseReport(ctx.tenantId, from, to);
  }

  @Get('tax-rules')
  @RequirePermissions('manufacture.read')
  taxRules(@GetTenantContext() ctx: TenantContext) {
    return this.purchaseGst.listTaxRules(ctx.tenantId);
  }

  @Get('product-classifications')
  @RequirePermissions('manufacture.read')
  listClassifications(
    @GetTenantContext() ctx: TenantContext,
    @Query('variantId') variantId?: string,
    @Query('productId') productId?: string,
  ) {
    return this.productGst.listClassifications(ctx.tenantId, variantId, productId);
  }

  @Post('product-classifications')
  @RequirePermissions('manufacture.manage')
  createClassification(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateProductGstClassificationDto,
  ) {
    return this.productGst.createClassification(ctx.tenantId, dto);
  }

  @Patch('product-classifications/:id')
  @RequirePermissions('manufacture.manage')
  updateClassification(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductGstClassificationDto,
  ) {
    return this.productGst.updateClassification(ctx.tenantId, id, dto);
  }
}
