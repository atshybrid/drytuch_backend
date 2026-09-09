import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  ManufactureFreeItemGrantType,
  ManufactureProductKind,
  ManufactureLotStatus,
  ManufactureWorkOrderStatus,
  ManufactureBatchStatus,
  ManufactureSchemeType,
} from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingService } from './manufacturing.service';
import { ManufacturingAccountingService } from './manufacturing-accounting.service';
import { ManufacturingProcurementService } from './manufacturing-procurement.service';
import { ManufacturingProcureV2Service } from './manufacturing-procure-v2.service';
import { ManufacturingProcessingService } from './manufacturing-processing.service';
import { ManufacturingPartnerService } from './manufacturing-partner.service';
import { ManufacturingSalesService } from './manufacturing-sales.service';
import { ManufacturingFinanceService } from './manufacturing-finance.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import {
  ManufacturingExpenseService,
  ManufacturingHrmService,
  ManufacturingReportsService,
} from './manufacturing-ops.service';
import { ManufacturingTraceService } from './manufacturing-trace.service';
import {
  CompleteWorkOrderDto,
  CreateBomDto,
  CreateGrnDto,
  CreateHoneyGrnDto,
  CreateMfgCategoryDto,
  CreateMfgPartnerDto,
  ConvertMfgInvoiceDto,
  CreateMfgSupplyBillDto,
  CreateMfgEmployeeDto,
  CreateMfgExpenseDto,
  RecordMfgSupplyBillPaymentDto,
  RejectMfgPaymentDto,
  ScanMfgGatePassDto,
  CreateProcurementDto,
  CreatePurchaseOrderDto,
  CreateTenantProductDto,
  CreateWorkOrderDto,
  ManufacturingLoginDto,
  PreviewProductionPlanDto,
  QcDecisionDto,
  QcHoneyCanDto,
  RecordPartnerPaymentDto,
  RecordPartnerReceiptDto,
  RecordWasteDto,
  ApplyMfgCreditNotesDto,
  CreateMfgInterestSlabDto,
  CreateMfgFreeItemSchemeDto,
  CreateMfgSalesSchemeDto,
  DueReceivablesQueryDto,
  IssueMfgCreditNoteDto,
  RunMfgInterestDto,
  UpdateMfgFinanceSettingsDto,
  UpdateMfgInterestSlabDto,
  UpdateMfgFreeItemSchemeDto,
  UpdateMfgSalesSchemeDto,
  UpdateHoneyCanQcDto,
  UpdateBomDto,
  UpdateManufactureSettingsDto,
  UpdateMfgPartnerCreditDto,
  UpdateMfgPartnerDto,
  UpdateProductProfileDto,
  UpdateTenantProductDto,
  UpsertProductVariantDto,
  SyncVariantCasePacksDto,
  CreateProcessingTankDto,
  PourCanToTankDto,
  FinalizeTankLotDto,
  CreateHoneyBomSpecDto,
  CreatePackingRunDto,
  RequestTankWastageDto,
  ApproveTankWastageDto,
  EmptyTankDto,
  MfgPartnerKind,
} from './dto/manufacturing.dto';

@ApiTags('Manufacturing')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing')
export class ManufacturingController {
  constructor(
    private readonly mfg: ManufacturingService,
    private readonly accounting: ManufacturingAccountingService,
    private readonly procurementService: ManufacturingProcurementService,
    private readonly procureV2: ManufacturingProcureV2Service,
    private readonly processing: ManufacturingProcessingService,
    private readonly trace: ManufacturingTraceService,
    private readonly partners: ManufacturingPartnerService,
    private readonly sales: ManufacturingSalesService,
    private readonly finance: ManufacturingFinanceService,
    private readonly hrm: ManufacturingHrmService,
    private readonly expenses: ManufacturingExpenseService,
    private readonly reports: ManufacturingReportsService,
    private readonly uploads: ManufacturingUploadService,
    private readonly auth: AuthService,
  ) {}

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manufacturing desk login (mobile + MPIN)' })
  async login(@Body() dto: ManufacturingLoginDto, @Req() req: Request) {
    const result = await this.auth.loginWithMobile(dto, req.ip, req.headers['user-agent']);
    if (result.user?.tenantId) {
      await this.mfg.assertManufacturingTenant(result.user.tenantId);
    }
    return {
      token: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      accessToken: result.tokens.accessToken,
      user: result.user,
    };
  }

  @Get('dashboard')
  @RequirePermissions('manufacture.read')
  dashboard(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.dashboard(ctx.tenantId);
  }

  @Get('settings')
  @RequirePermissions('manufacture.read')
  settings(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.getSettings(ctx.tenantId);
  }

  @Put('settings')
  @RequirePermissions('manufacture.manage')
  updateSettings(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: UpdateManufactureSettingsDto,
  ) {
    return this.mfg.updateSettings(ctx.tenantId, dto);
  }

  @Post('settings/invoice-assets/uploads')
  @RequirePermissions('manufacture.manage')
  @UseInterceptors(FilesInterceptor('files', 3, { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload logo, stamp, or signature for invoices' })
  uploadInvoiceAssets(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.uploads.saveInvoiceAssets(files, ctx.tenantId);
  }

  @Get('vendors')
  @RequirePermissions('manufacture.read')
  vendors(@GetTenantContext() ctx: TenantContext) {
    return this.procurementService.listVendors(ctx.tenantId);
  }

  @Get('procurement')
  @RequirePermissions('manufacture.read')
  listProcurementHistory(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.listProcurement(ctx.tenantId);
  }

  @Post('procurement')
  @RequirePermissions('manufacture.manage')
  createProcurement(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateProcurementDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.createProcurement(ctx.tenantId, dto, user.id);
  }

  @Get('inventory')
  @RequirePermissions('manufacture.read')
  inventory(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind?: ManufactureProductKind,
  ) {
    return this.mfg.listInventory(ctx.tenantId, kind);
  }

  @Get('categories')
  @RequirePermissions('manufacture.read')
  productCategories(
    @GetTenantContext() ctx: TenantContext,
    @Query('productKind') productKind?: ManufactureProductKind,
  ) {
    return this.mfg.listProductCategories(ctx.tenantId, productKind);
  }

  @Post('categories')
  @RequirePermissions('manufacture.manage')
  createProductCategory(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgCategoryDto,
  ) {
    return this.mfg.createProductCategory(ctx.tenantId, dto);
  }

  @Get('waste')
  @RequirePermissions('manufacture.read')
  waste(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.listWaste(ctx.tenantId);
  }

  @Post('waste')
  @RequirePermissions('manufacture.production')
  recordWaste(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: RecordWasteDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.recordWaste(ctx.tenantId, dto, user.id);
  }

  @Get('gst/summary')
  @RequirePermissions('manufacture.read')
  gstSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.gstSummary(ctx.tenantId, from, to);
  }

  @Get('gst/gstr1')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GSTR-1 outward supplies summary (B2B/B2C/HSN)' })
  gstr1Summary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.gstr1Summary(ctx.tenantId, from, to);
  }

  @Get('gst/gstr1.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-1 CSV for GST portal offline tool' })
  async gstr1Csv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const file = await this.accounting.gstr1Csv(ctx.tenantId, from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/gstr1-b2b.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-1 B2B only CSV' })
  async gstr1B2bCsv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const file = await this.accounting.gstr1B2bCsv(ctx.tenantId, from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/gstr1-hsn.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-1 HSN summary CSV (Table 12)' })
  async gstr1HsnCsv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const file = await this.accounting.gstr1HsnCsv(ctx.tenantId, from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/gstr2')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GSTR-2 inward supplies & ITC summary' })
  gstr2Summary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.gstr2Summary(ctx.tenantId, from, to);
  }

  @Get('gst/gstr2.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-2 CSV for portal' })
  async gstr2Csv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const file = await this.accounting.gstr2Csv(ctx.tenantId, from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/gstr3b')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GSTR-3B summary — output vs ITC vs net payable' })
  gstr3bSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.gstr3bSummary(ctx.tenantId, from, to);
  }

  @Get('gst/gstr3b.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-3B summary CSV' })
  async gstr3bCsv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const file = await this.accounting.gstr3bCsv(ctx.tenantId, from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('warehouses')
  @RequirePermissions('manufacture.read')
  warehouses(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.listWarehouses(ctx.tenantId);
  }

  @Get('products')
  @RequirePermissions('manufacture.read')
  products(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind?: ManufactureProductKind,
    @Query('rawClass') rawClass?: string,
  ) {
    return this.mfg.listProducts(ctx.tenantId, kind, rawClass);
  }

  @Get('products/:id')
  @RequirePermissions('manufacture.read')
  getProduct(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.mfg.getProduct(ctx.tenantId, id);
  }

  @Post('products')
  @RequirePermissions('manufacture.manage')
  createProduct(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateTenantProductDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.createProduct(ctx.tenantId, dto, user.id);
  }

  @Put('products/:id')
  @RequirePermissions('manufacture.manage')
  updateProduct(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantProductDto,
  ) {
    return this.mfg.updateTenantProduct(ctx.tenantId, id, dto);
  }

  @Delete('products/:id')
  @RequirePermissions('manufacture.manage')
  deleteProduct(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.mfg.deleteProduct(ctx.tenantId, id);
  }

  @Put('products/:id/profile')
  @RequirePermissions('manufacture.manage')
  updateProfile(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductProfileDto,
  ) {
    return this.mfg.updateProductProfile(ctx.tenantId, id, dto);
  }

  @Post('products/:id/variants')
  @RequirePermissions('manufacture.manage')
  createVariant(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertProductVariantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.upsertProductVariant(ctx.tenantId, id, dto, undefined, user.id);
  }

  @Put('products/:id/variants/:variantId')
  @RequirePermissions('manufacture.manage')
  updateVariant(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: UpsertProductVariantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.upsertProductVariant(ctx.tenantId, id, dto, variantId, user.id);
  }

  @Delete('products/:id/variants/:variantId')
  @RequirePermissions('manufacture.manage')
  deleteVariant(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
  ) {
    return this.mfg.deleteProductVariant(ctx.tenantId, id, variantId);
  }

  @Get('products/:id/variants/:variantId/case-packs')
  @RequirePermissions('manufacture.read')
  listVariantCasePacks(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
  ) {
    return this.mfg.listVariantCasePacks(ctx.tenantId, id, variantId);
  }

  @Put('products/:id/variants/:variantId/case-packs')
  @RequirePermissions('manufacture.manage')
  syncVariantCasePacks(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: SyncVariantCasePacksDto,
  ) {
    return this.mfg.syncVariantCasePacks(ctx.tenantId, id, variantId, dto);
  }

  @Get('boms')
  @RequirePermissions('manufacture.bom')
  listBoms(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.listBoms(ctx.tenantId);
  }

  @Post('boms')
  @RequirePermissions('manufacture.bom')
  createBom(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateBomDto) {
    return this.mfg.createBom(ctx.tenantId, dto);
  }

  @Put('boms/:id')
  @RequirePermissions('manufacture.bom')
  updateBom(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBomDto,
  ) {
    return this.mfg.updateBom(ctx.tenantId, id, dto);
  }

  @Get('work-orders/preview')
  @RequirePermissions('manufacture.read')
  previewProductionPlan(
    @GetTenantContext() ctx: TenantContext,
    @Query() dto: PreviewProductionPlanDto,
  ) {
    return this.mfg.previewProductionPlan(ctx.tenantId, dto);
  }

  @Get('work-orders/:id/execution')
  @RequirePermissions('manufacture.read')
  workOrderExecution(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.mfg.getWorkOrderExecution(ctx.tenantId, id);
  }

  @Get('work-orders')
  @RequirePermissions('manufacture.production')
  workOrders(
    @GetTenantContext() ctx: TenantContext,
    @Query('status', new ParseEnumPipe(ManufactureWorkOrderStatus, { optional: true }))
    status?: ManufactureWorkOrderStatus,
  ) {
    return this.mfg.listWorkOrders(ctx.tenantId, status);
  }

  @Post('work-orders')
  @RequirePermissions('manufacture.production')
  createWorkOrder(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateWorkOrderDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.createWorkOrder(ctx.tenantId, dto, user.id);
  }

  @Post('work-orders/:id/release')
  @RequirePermissions('manufacture.production')
  release(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.releaseWorkOrder(ctx.tenantId, id, user.id);
  }

  @Post('work-orders/:id/start')
  @RequirePermissions('manufacture.production')
  start(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.mfg.startWorkOrder(ctx.tenantId, id);
  }

  @Post('work-orders/:id/complete')
  @RequirePermissions('manufacture.production')
  complete(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteWorkOrderDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.completeWorkOrder(ctx.tenantId, id, dto.qtyProduced, user.id);
  }

  @Post('work-orders/:id/cancel')
  @RequirePermissions('manufacture.production')
  cancel(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.mfg.cancelWorkOrder(ctx.tenantId, id);
  }

  @Get('purchase-orders')
  @RequirePermissions('manufacture.read')
  listPurchaseOrders(@GetTenantContext() ctx: TenantContext) {
    return this.procurementService.listPurchaseOrders(ctx.tenantId);
  }

  @Post('purchase-orders')
  @RequirePermissions('manufacture.po')
  createPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreatePurchaseOrderDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.createPurchaseOrderV2(ctx.tenantId, dto, user.id);
  }

  @Post('purchase-orders/:id/submit')
  @RequirePermissions('manufacture.po')
  submitPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.submitPoForApproval(ctx.tenantId, id, user.id);
  }

  @Post('purchase-orders/:id/approve-l1')
  @RequirePermissions('manufacture.po.l1')
  approvePurchaseOrderL1(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.approvePoL1(ctx.tenantId, id, user.id);
  }

  @Post('purchase-orders/:id/approve-l2')
  @RequirePermissions('manufacture.po.l2')
  approvePurchaseOrderL2(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.approvePoL2(ctx.tenantId, id, user.id);
  }

  @Post('purchase-orders/:id/approve')
  @RequirePermissions('manufacture.po.l2')
  approvePurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.approvePoL2(ctx.tenantId, id, user.id);
  }

  @Post('honey-grns')
  @RequirePermissions('manufacture.grn')
  createHoneyGrn(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateHoneyGrnDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.createHoneyGrn(ctx.tenantId, dto, user.id);
  }

  @Get('honey-cans')
  @RequirePermissions('manufacture.read')
  honeyCans(
    @GetTenantContext() ctx: TenantContext,
    @Query('status', new ParseEnumPipe(ManufactureLotStatus, { optional: true }))
    status?: ManufactureLotStatus,
  ) {
    return this.procureV2.listHoneyCans(ctx.tenantId, status);
  }

  @Get('honey-cans/barcode-preview')
  @RequirePermissions('manufacture.read')
  previewHoneyBarcodes(
    @GetTenantContext() ctx: TenantContext,
    @Query('count') count?: string,
  ) {
    const n = Math.min(Math.max(parseInt(count ?? '1', 10) || 1, 1), 500);
    return this.procureV2.previewHoneyCanBarcodes(ctx.tenantId, n);
  }

  @Post('honey-cans/qc')
  @RequirePermissions('manufacture.qc')
  qcHoneyCan(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: QcHoneyCanDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.qcHoneyCan(ctx.tenantId, dto, user.id);
  }

  @Patch('honey-cans/:id/qc')
  @RequirePermissions('manufacture.qc')
  updateHoneyCanQc(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHoneyCanQcDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.updateHoneyCanQc(ctx.tenantId, id, dto, user.id);
  }

  @Get('partners/:partnerId/ledger')
  @RequirePermissions('manufacture.ledger')
  partnerLedger(
    @GetTenantContext() ctx: TenantContext,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ) {
    return this.procureV2.getPartnerLedger(ctx.tenantId, partnerId);
  }

  @Get('partners')
  @RequirePermissions('manufacture.read')
  listPartners(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind?: MfgPartnerKind | 'all',
    @Query('group') group?: 'suppliers' | 'customers',
    @Query('search') search?: string,
    @Query('overCredit') overCredit?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.partners.listPartners(ctx.tenantId, {
      kind: kind ?? 'all',
      group,
      search,
      overCredit: overCredit === 'true',
      activeOnly: activeOnly !== 'false',
    });
  }

  @Get('partners/gstin/:gstin')
  @RequirePermissions('manufacture.manage')
  lookupGstin(@Param('gstin') gstin: string) {
    return this.partners.lookupGstin(gstin);
  }

  @Get('partners/next-code')
  @RequirePermissions('manufacture.manage')
  previewPartnerCode(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind: MfgPartnerKind = 'supplier',
  ) {
    return this.partners.previewPartnerCode(ctx.tenantId, kind);
  }

  @Get('partners/districts')
  @RequirePermissions('manufacture.read')
  listPartnerDistricts(@Query('state') state: string) {
    return this.partners.listDistrictsByState(state ?? '');
  }

  @Get('partners/:id')
  @RequirePermissions('manufacture.read')
  getPartner(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.partners.getPartner(ctx.tenantId, id);
  }

  @Post('partners')
  @RequirePermissions('manufacture.manage')
  createPartner(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgPartnerDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partners.createPartner(ctx, dto, user.id);
  }

  @Put('partners/:id')
  @RequirePermissions('manufacture.manage')
  updatePartner(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgPartnerDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partners.updatePartner(ctx, id, dto, user.id);
  }

  @Put('partners/:id/credit')
  @RequirePermissions('manufacture.partner.credit')
  updatePartnerCredit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgPartnerCreditDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partners.updateCredit(ctx, id, dto, user.id);
  }

  @Post('partners/payments')
  @RequirePermissions('manufacture.ledger')
  recordPartnerPayment(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: RecordPartnerPaymentDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procureV2.recordPartnerPayment(ctx.tenantId, dto, user.id);
  }

  @Post('partners/receipts')
  @RequirePermissions('manufacture.ledger')
  recordPartnerReceipt(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: RecordPartnerReceiptDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partners.recordReceipt(ctx, dto, user.id);
  }

  @Get('partners/:id/sales-summary')
  @RequirePermissions('manufacture.read')
  partnerSalesSummary(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.finance.getPartnerSalesSummary(ctx.tenantId, id);
  }

  @Get('finance/settings')
  @RequirePermissions('manufacture.read')
  getFinanceSettings(@GetTenantContext() ctx: TenantContext) {
    return this.finance.getFinanceSettings(ctx.tenantId);
  }

  @Patch('finance/settings')
  @RequirePermissions('manufacture.manage')
  updateFinanceSettings(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: UpdateMfgFinanceSettingsDto,
  ) {
    return this.finance.updateFinanceSettings(ctx.tenantId, dto);
  }

  @Get('finance/interest-slabs')
  @RequirePermissions('manufacture.read')
  listInterestSlabs(@GetTenantContext() ctx: TenantContext) {
    return this.finance.listInterestSlabs(ctx.tenantId);
  }

  @Post('finance/interest-slabs')
  @RequirePermissions('manufacture.manage')
  createInterestSlab(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgInterestSlabDto,
  ) {
    return this.finance.createInterestSlab(ctx.tenantId, dto);
  }

  @Patch('finance/interest-slabs/:id')
  @RequirePermissions('manufacture.manage')
  updateInterestSlab(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgInterestSlabDto,
  ) {
    return this.finance.updateInterestSlab(ctx.tenantId, id, dto);
  }

  @Post('finance/run-interest')
  @RequirePermissions('manufacture.manage')
  runInterest(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: RunMfgInterestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.finance.calculateAndPostInterest(
      ctx.tenantId,
      dto.partnerId,
      dto.asOfDate,
      user.id,
    );
  }

  @Get('finance/schemes')
  @RequirePermissions('manufacture.read')
  listSchemes(
    @GetTenantContext() ctx: TenantContext,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.finance.listSchemes(ctx.tenantId, activeOnly !== 'false');
  }

  @Post('finance/schemes')
  @RequirePermissions('manufacture.manage')
  createScheme(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgSalesSchemeDto,
  ) {
    return this.finance.createScheme(ctx.tenantId, {
      ...dto,
      schemeType: dto.schemeType as ManufactureSchemeType,
    });
  }

  @Patch('finance/schemes/:id')
  @RequirePermissions('manufacture.manage')
  updateScheme(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgSalesSchemeDto,
  ) {
    return this.finance.updateScheme(ctx.tenantId, id, dto);
  }

  @Get('finance/free-item-schemes')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'List buy-X-get-Y-free schemes (product / SKU level)' })
  listFreeItemSchemes(
    @GetTenantContext() ctx: TenantContext,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.finance.listFreeItemSchemes(ctx.tenantId, activeOnly !== 'false');
  }

  @Post('finance/free-item-schemes')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Create free qty scheme' })
  createFreeItemScheme(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgFreeItemSchemeDto,
  ) {
    return this.finance.createFreeItemScheme(ctx.tenantId, {
      ...dto,
      freeGrantType: dto.freeGrantType as ManufactureFreeItemGrantType | undefined,
    });
  }

  @Patch('finance/free-item-schemes/:id')
  @RequirePermissions('manufacture.manage')
  updateFreeItemScheme(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgFreeItemSchemeDto,
  ) {
    return this.finance.updateFreeItemScheme(ctx.tenantId, id, {
      ...dto,
      freeGrantType: dto.freeGrantType as ManufactureFreeItemGrantType | undefined,
    });
  }

  @Get('finance/credit-notes')
  @RequirePermissions('manufacture.read')
  listCreditNotes(
    @GetTenantContext() ctx: TenantContext,
    @Query('partnerId') partnerId?: string,
    @Query('status') status?: string,
  ) {
    return this.finance.listCreditNotes(ctx.tenantId, {
      partnerId,
      status: status as never,
    });
  }

  @Post('finance/credit-notes')
  @RequirePermissions('manufacture.manage')
  issueCreditNote(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: IssueMfgCreditNoteDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.finance.issueCreditNote(ctx.tenantId, dto, user.id);
  }

  @Post('finance/credit-notes/apply')
  @RequirePermissions('manufacture.manage')
  applyCreditNotes(
    @GetTenantContext() ctx: TenantContext,
    @Query('billId', ParseUUIDPipe) billId: string,
    @Body() dto: ApplyMfgCreditNotesDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.finance.applyCreditNotesToBill(ctx.tenantId, billId, dto.applications, user.id);
  }

  @Get('roles')
  @RequirePermissions('manufacture.read')
  mfgRoles() {
    return this.procureV2.listMfgRoles();
  }

  @Get('grns')
  @RequirePermissions('manufacture.read')
  listGrns(@GetTenantContext() ctx: TenantContext) {
    return this.procurementService.listGrns(ctx.tenantId);
  }

  @Post('grns')
  @RequirePermissions('manufacture.manage')
  createGrn(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateGrnDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procurementService.createGrn(ctx.tenantId, dto, user.id);
  }

  @Post('grns/:id/post')
  @RequirePermissions('manufacture.manage')
  postGrn(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procurementService.postGrn(ctx.tenantId, id, user.id);
  }

  @Post('qc')
  @RequirePermissions('manufacture.qc')
  qcDecision(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: QcDecisionDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.procurementService.qcDecision(ctx.tenantId, dto, user.id);
  }

  @Get('lots')
  @RequirePermissions('manufacture.read')
  rawLots(
    @GetTenantContext() ctx: TenantContext,
    @Query('status', new ParseEnumPipe(ManufactureLotStatus, { optional: true }))
    status?: ManufactureLotStatus,
  ) {
    return this.procurementService.listRawLots(ctx.tenantId, status);
  }

  @Get('batches')
  @RequirePermissions('manufacture.read')
  productionBatches(
    @GetTenantContext() ctx: TenantContext,
    @Query('status', new ParseEnumPipe(ManufactureBatchStatus, { optional: true }))
    status?: ManufactureBatchStatus,
  ) {
    return this.trace.listProductionBatches(ctx.tenantId, { status });
  }

  @Get('trace/forward/:rawLotId')
  @RequirePermissions('manufacture.read')
  forwardTrace(
    @GetTenantContext() ctx: TenantContext,
    @Param('rawLotId', ParseUUIDPipe) rawLotId: string,
  ) {
    return this.trace.forwardTrace(ctx.tenantId, rawLotId);
  }

  @Get('trace/backward/:batchId')
  @RequirePermissions('manufacture.read')
  backwardTrace(
    @GetTenantContext() ctx: TenantContext,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.trace.backwardTrace(ctx.tenantId, batchId);
  }

  @Get('tanks')
  @RequirePermissions('manufacture.read')
  listTanks(@GetTenantContext() ctx: TenantContext) {
    return this.processing.listTanks(ctx.tenantId);
  }

  @Post('tanks')
  @RequirePermissions('manufacture.manage')
  createTank(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateProcessingTankDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.createTank(ctx.tenantId, dto, user.id);
  }

  @Post('tanks/:id/empty')
  @RequirePermissions('manufacture.production')
  emptyTank(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EmptyTankDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.emptyTank(ctx.tenantId, id, dto, user.id);
  }

  @Get('processing/cans')
  @RequirePermissions('manufacture.production')
  processableCans(
    @GetTenantContext() ctx: TenantContext,
    @Query('linkedFinishedProductId') linkedFinishedProductId?: string,
  ) {
    return this.processing.listProcessableCans(ctx.tenantId, linkedFinishedProductId);
  }

  @Get('processing/cans/emptied')
  @RequirePermissions('manufacture.read')
  emptiedCans(@GetTenantContext() ctx: TenantContext) {
    return this.processing.listEmptiedCans(ctx.tenantId);
  }

  @Post('processing/pour')
  @RequirePermissions('manufacture.production')
  pourCan(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: PourCanToTankDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.pourCanToTank(ctx.tenantId, dto, user.id);
  }

  @Post('processing/finalize-tank-lot')
  @RequirePermissions('manufacture.production')
  finalizeTankLot(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: FinalizeTankLotDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.finalizeTankLot(ctx.tenantId, dto, user.id);
  }

  @Get('tank-lots')
  @RequirePermissions('manufacture.read')
  tankLots(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
  ) {
    return this.processing.listTankLots(ctx.tenantId, status as any);
  }

  @Put('boms/:id/honey-spec')
  @RequirePermissions('manufacture.bom')
  upsertHoneyBomSpec(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateHoneyBomSpecDto,
  ) {
    return this.processing.upsertHoneyBomSpec(ctx.tenantId, id, dto);
  }

  @Get('boms/:id/honey-spec')
  @RequirePermissions('manufacture.bom')
  getHoneyBomSpec(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.processing.getHoneyBomSpec(ctx.tenantId, id);
  }

  @Get('packing/preview')
  @RequirePermissions('manufacture.production')
  previewPacking(
    @GetTenantContext() ctx: TenantContext,
    @Query('bomId') bomId: string,
    @Query('tankLotId') tankLotId: string,
    @Query('qtyBottles') qtyBottles: string,
  ) {
    return this.processing.previewPacking(
      ctx.tenantId,
      bomId,
      tankLotId,
      Math.max(1, parseInt(qtyBottles ?? '1', 10) || 1),
    );
  }

  @Post('packing/runs')
  @RequirePermissions('manufacture.production')
  createPackingRun(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreatePackingRunDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.createPackingRun(ctx.tenantId, dto, user.id);
  }

  @Get('packing/runs')
  @RequirePermissions('manufacture.read')
  packingRuns(@GetTenantContext() ctx: TenantContext) {
    return this.processing.listPackingRuns(ctx.tenantId);
  }

  @Post('tanks/wastage')
  @RequirePermissions('manufacture.production')
  requestTankWastage(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: RequestTankWastageDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.requestTankWastage(ctx.tenantId, dto, user.id);
  }

  @Post('tanks/wastage/:id/approve')
  @RequirePermissions('manufacture.po.l2')
  approveTankWastage(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveTankWastageDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.approveTankWastage(ctx.tenantId, id, dto, user.id);
  }

  @Get('tanks/wastage')
  @RequirePermissions('manufacture.read')
  listTankWastage(@GetTenantContext() ctx: TenantContext) {
    return this.processing.listWastageRequests(ctx.tenantId);
  }

  // ─── FG Sales ─────────────────────────────────────────────────────────────

  @Get('sales/dashboard')
  @RequirePermissions('manufacture.sales.read')
  salesDashboard(@GetTenantContext() ctx: TenantContext) {
    return this.sales.salesDashboard(ctx.tenantId);
  }

  @Get('sales/bills')
  @RequirePermissions('manufacture.sales.read')
  listSupplyBills(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('overdue') overdue?: string,
    @Query('partnerId') partnerId?: string,
  ) {
    return this.sales.listSupplyBills(ctx.tenantId, {
      status,
      overdue: overdue === 'true',
      partnerId,
    });
  }

  @Get('sales/bills/:id')
  @RequirePermissions('manufacture.sales.read')
  getSupplyBill(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.sales.getSupplyBill(ctx.tenantId, id);
  }

  @Post('sales/bills')
  @RequirePermissions('manufacture.sales.create')
  createSupplyBill(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgSupplyBillDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.createSupplyBill(ctx, dto, user.id);
  }

  @Post('sales/bills/:id/payments')
  @RequirePermissions('manufacture.sales.collect')
  recordBillPayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordMfgSupplyBillPaymentDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.recordPayment(ctx, id, dto, user.id, user.permissions);
  }

  @Post('sales/payment-proofs/uploads')
  @RequirePermissions('manufacture.sales.collect')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload payment proof (UTR screenshot, bank receipt, PDF)' })
  uploadPaymentProof(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.savePaymentProof(file, ctx.tenantId);
  }

  @Get('sales/payments/pending')
  @RequirePermissions('manufacture.sales.collect.approve')
  @ApiOperation({ summary: 'Payments awaiting accounts approval' })
  listPendingPayments(@GetTenantContext() ctx: TenantContext) {
    return this.sales.listPendingPayments(ctx.tenantId);
  }

  @Post('sales/payments/:paymentId/approve')
  @RequirePermissions('manufacture.sales.collect.approve')
  @ApiOperation({ summary: 'Approve submitted customer payment' })
  approvePayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.approvePayment(ctx, paymentId, user.id);
  }

  @Post('sales/payments/:paymentId/reject')
  @RequirePermissions('manufacture.sales.collect.approve')
  @ApiOperation({ summary: 'Reject submitted customer payment' })
  rejectPayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: RejectMfgPaymentDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.rejectPayment(ctx, paymentId, user.id, dto.reason);
  }

  @Post('sales/bills/:id/convert-invoice')
  @RequirePermissions('manufacture.sales.invoice')
  convertBillToInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertMfgInvoiceDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.convertToGstInvoice(ctx, id, user.id, {
      forceOnCredit: dto.forceOnCredit === true,
    });
  }

  @Get('sales/bills/:id/print')
  @RequirePermissions('manufacture.sales.read')
  printSupplyBill(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('layout') layout?: string,
    @Query('format') format?: string,
    @Query('orientation') orientation?: string,
  ) {
    return this.sales.getSupplyBillPrint(ctx.tenantId, id, layout ?? format, orientation);
  }

  @Get('sales/bills/:id/gst-print')
  @RequirePermissions('manufacture.sales.read')
  printGstInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('layout') layout?: string,
    @Query('format') format?: string,
    @Query('orientation') orientation?: string,
  ) {
    return this.sales.getGstInvoicePrint(ctx.tenantId, id, layout ?? format, orientation);
  }

  @Get('sales/bills/:id/gate-print')
  @RequirePermissions('manufacture.sales.read')
  printGatePassForBill(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('layout') layout?: string,
    @Query('format') format?: string,
    @Query('orientation') orientation?: string,
  ) {
    return this.sales.getGatePassPrintByBill(ctx.tenantId, id, layout ?? format, orientation);
  }

  // ─── Gate pass ──────────────────────────────────────────────────────────────

  @Get('gate/passes')
  @RequirePermissions('manufacture.gate.read')
  listGatePasses(@GetTenantContext() ctx: TenantContext, @Query('status') status?: string) {
    return this.sales.listGatePasses(ctx.tenantId, status);
  }

  @Post('gate/scan')
  @RequirePermissions('manufacture.gate.scan')
  scanGatePass(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: ScanMfgGatePassDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.scanGatePass(ctx, dto, user.id);
  }

  // ─── HRM ────────────────────────────────────────────────────────────────────

  @Get('hrm/employees')
  @RequirePermissions('manufacture.hrm.read')
  listEmployees(@GetTenantContext() ctx: TenantContext, @Query('activeOnly') activeOnly?: string) {
    return this.hrm.listEmployees(ctx.tenantId, activeOnly !== 'false');
  }

  @Post('hrm/employees')
  @RequirePermissions('manufacture.hrm.manage')
  createEmployee(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateMfgEmployeeDto) {
    return this.hrm.createEmployee(ctx.tenantId, dto);
  }

  @Put('hrm/employees/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateEmployee(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMfgEmployeeDto & { isActive?: boolean },
  ) {
    return this.hrm.updateEmployee(ctx.tenantId, id, dto);
  }

  // ─── Expenses ───────────────────────────────────────────────────────────────

  @Get('expenses')
  @RequirePermissions('manufacture.expense.read')
  listExpenses(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('category') category?: string,
  ) {
    return this.expenses.listExpenses(ctx.tenantId, from, to, category);
  }

  @Post('expenses')
  @RequirePermissions('manufacture.expense.manage')
  createExpense(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgExpenseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.expenses.createExpense(ctx.tenantId, dto as never, user.id);
  }

  // ─── Reports ──────────────────────────────────────────────────────────────

  @Get('reports/summary')
  @RequirePermissions('manufacture.reports')
  businessSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reports.businessSummary(ctx.tenantId, from, to);
  }

  @Get('reports/sales.csv')
  @RequirePermissions('manufacture.reports')
  exportSalesCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reports.exportSalesCsv(ctx.tenantId, from, to);
  }

  @Get('reports/expenses.csv')
  @RequirePermissions('manufacture.reports')
  exportExpensesCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reports.exportExpensesCsv(ctx.tenantId, from, to);
  }

  @Get('reports/receivables')
  @RequirePermissions('manufacture.reports')
  dueReceivablesReport(
    @GetTenantContext() ctx: TenantContext,
    @Query() query: DueReceivablesQueryDto,
  ) {
    return this.reports.dueReceivablesReport(ctx.tenantId, query);
  }

  @Get('reports/receivables.csv')
  @RequirePermissions('manufacture.reports')
  exportDueReceivablesCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query() query: DueReceivablesQueryDto,
  ) {
    return this.reports.exportDueReceivablesCsv(ctx.tenantId, query);
  }
}
