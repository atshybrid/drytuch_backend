import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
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
import {
  Public,
  RequireAnyPermissions,
  RequirePermissions,
} from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingService } from './manufacturing.service';
import { ManufacturingAccountingService } from './manufacturing-accounting.service';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import { ManufacturingTreasuryBankService } from './manufacturing-treasury-bank.service';
import {
  CreateMfgTreasuryBankAccountDto,
  UpdateMfgTreasuryBankAccountDto,
} from './dto/manufacturing-treasury-bank.dto';
import { ManufacturingProcurementService } from './manufacturing-procurement.service';
import { ManufacturingProcureV2Service } from './manufacturing-procure-v2.service';
import { ManufacturingProcessingService } from './manufacturing-processing.service';
import { ManufacturingPartnerService } from './manufacturing-partner.service';
import { ManufacturingSalesService } from './manufacturing-sales.service';
import { ManufacturingFinanceService } from './manufacturing-finance.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import { ManufacturingReportsService } from './manufacturing-ops.service';
import { ManufacturingHrmService } from './manufacturing-hrm.service';
import { normalizeHrmLetterTypeParam } from './manufacturing-hrm-letter-template.bridge';
import { ManufacturingHrmTeamService } from './manufacturing-hrm-team.service';
import { ManufacturingHrmAdvancedService } from './manufacturing-hrm-advanced.service';
import { ManufacturingHrmAttendanceService } from './manufacturing-hrm-attendance.service';
import { ManufacturingTraceService } from './manufacturing-trace.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingBranchIncentiveService } from './manufacturing-branch-incentive.service';
import { ManufacturingBranchAuditService } from './manufacturing-branch-audit.service';
import { ManufacturingBranchReportsService } from './manufacturing-branch-reports.service';
import { resolveLegalEntityScope, resolveHrmEmployeeListLegalEntityScope } from './manufacturing-org-scope.util';
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';
import { ManufacturingBranchDiscountService } from './manufacturing-branch-discount.service';
import { ManufacturingBranchCounterService } from './manufacturing-branch-counter.service';
import { ManufacturingEmployeeMovementService } from './manufacturing-employee-movement.service';
import { ManufacturingVoiceBillingService } from './manufacturing-voice-billing.service';
import { ManufacturingDevWipeService } from './manufacturing-dev-wipe.service';
import { AiService } from '../ai/ai.service';
import {
  CompleteWorkOrderDto,
  CreateBomDto,
  CreateGrnDto,
  CreateHoneyGrnDto,
  CreateMfgCategoryDto,
  CreateMfgPartnerDto,
  QuickMfgCustomerDto,
  ConvertMfgInvoiceDto,
  CreateMfgSupplyBillDto,
  CreateMfgDepartmentDto,
  CreateMfgDesignationDto,
  CreateMfgEmployeeDocumentDto,
  CreateMfgEmployeeDto,
  CreateMfgStockTransferDto,
  CreateMfgWarehouseDto,
  CreateMfgEmployeeExperienceDto,
  DispatchMfgStockTransferDto,
  AssignMfgRetailBranchStaffDto,
  CreateMfgBranchStockRequestDto,
  CreateRetailDiscountCodeDto,
  ValidateRetailDiscountCodeDto,
  CalculateMfgBranchIncentiveDto,
  CloseMfgBranchDayDto,
  OpenRetailBranchCounterDto,
  CloseRetailBranchCounterDto,
  ApproveRetailBranchCounterSettlementDto,
  CreateMfgBranchStockAuditDto,
  CreateMfgRetailBranchDto,
  UpdateMfgBranchIncentiveConfigDto,
  UpdateMfgBranchStockAuditLinesDto,
  DriverTrackLocationDto,
  PreviewMfgStockTransferDto,
  EmailMfgGstFilingPackDto,
  UpdateMfgBranchConfigDto,
  UpdateMfgBranchBudgetsDto,
  MfgReorderTransferDraftsDto,
  MfgPlannerTransferDraftsDto,
  UpdateMfgRetailBranchDto,
  UpdateMfgBranchProfileDto,
  RejectMfgBranchStockRequestDto,
  ApproveMfgBranchStockRequestDto,
  ApproveRetailSaleRefundDto,
  CreateRetailSaleReturnDto,
  RejectRetailSaleReturnDto,
  CreateMfgEmployeeBranchMovementDto,
  ReceiveMfgBranchStockRequestDto,
  RejectMfgEmployeeBranchMovementDto,
  ApproveMfgStockDamageSettlementDto,
  RejectMfgBranchStaffDto,
  UpdateMfgStockTransferDto,
  UpdateMfgWarehouseDto,
  UpdateMfgWarehouseProfileDto,
  CreateMfgExpenseDto,
  CreateMfgCashTransferDto,
  ApproveMfgCashTransferDto,
  UpdateMfgExpenseDto,
  CreateMfgShiftDto,
  ApplyMfgLeaveDto,
  CreateMfgAdvanceDto,
  CreateMfgDeductionDto,
  CreateMfgLeaveTypeDto,
  InitMfgLeaveBalancesDto,
  SetMfgLeavePolicyRoleRuleDto,
  UpdateMfgLeavePolicyDto,
  UpdateMfgLeaveBalanceDto,
  UpsertMfgLeavePolicyDto,
  FaceMfgCheckInDto,
  FieldMfgCheckInDto,
  FieldMfgRoutePingDto,
  MfgAttendanceCorrectionDto,
  MfgVoidBranchCheckoutDto,
  MfgAttendanceHrVerifyRequestDto,
  MfgAttendancePunchDto,
  MfgHrVerifyAttendanceFlagDto,
  MfgBindDeviceDto,
  MfgCreateWorkSiteDto,
  MfgUpdateWorkSiteDto,
  MfgFaceEnrollDto,
  MfgOfflineSyncDto,
  MfgReviewCorrectionDto,
  MfgRosterUpsertDto,
  MfgWorkSiteAssignDto,
  InitiateMfgExitDto,
  InviteMfgEmployeeDto,
  ReviewMfgLeaveDto,
  RevokeMfgLeaveDto,
  UpdateMfgExitChecklistDto,
  UpdateMfgLeaveTypeDto,
  UpdateMfgPayrollLineDto,
  MarkMfgAttendanceDto,
  MfgIdCardBatchPdfDto,
  MfgPayrollPeriodDto,
  UpdateMfgDepartmentDto,
  UpdateMfgDesignationDto,
  UpdateMfgEmployeeDto,
  PatchMfgEmployeeLetterDto,
  UpdateMfgShiftDto,
  CreateMfgExpenseCategoryDto,
  CreateMfgIncomeDto,
  CreateMfgTreasuryVoucherDto,
  LegacyCashLedgerSyncDto,
  RejectMfgTreasuryDto,
  RecordMfgSupplyBillPaymentDto,
  RejectMfgPaymentDto,
  ApproveMfgGatePassExitDto,
  ScanMfgGatePassDto,
  CreateProcurementDto,
  CreatePurchaseOrderDto,
  CloneProductToBrandsDto,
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
  ApplyPartnerWalletDto,
  CreateMfgInterestSlabDto,
  CreateMfgCashDiscountSlabDto,
  CreateMfgFreeItemSchemeDto,
  CreateMfgSalesSchemeDto,
  DueReceivablesQueryDto,
  IssueMfgCreditNoteDto,
  RunMfgInterestDto,
  SettlePartnerInterestDto,
  UpdateMfgFinanceSettingsDto,
  UpdateMfgInterestSlabDto,
  UpdateMfgCashDiscountSlabDto,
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
  CreateBulkPackingRunsDto,
  RequestTankWastageDto,
  ApproveTankWastageDto,
  EmptyTankDto,
  MfgPartnerKind,
  FgUnitLabelThermalPrintDto,
  FgUnitLabelBodyDto,
} from './dto/manufacturing.dto';
import { ManufacturingFgLabelService } from './manufacturing-fg-label.service';
import { ManufacturingRetailSaleReturnService } from './manufacturing-retail-sale-return.service';
import { ManufacturingPaymentCollectService } from './manufacturing-payment-collect.service';

@ApiTags('Manufacturing')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing')
export class ManufacturingController {
  constructor(
    private readonly mfg: ManufacturingService,
    private readonly accounting: ManufacturingAccountingService,
    private readonly treasury: ManufacturingTreasuryService,
    private readonly treasuryBanks: ManufacturingTreasuryBankService,
    private readonly procurementService: ManufacturingProcurementService,
    private readonly procureV2: ManufacturingProcureV2Service,
    private readonly processing: ManufacturingProcessingService,
    private readonly trace: ManufacturingTraceService,
    private readonly partners: ManufacturingPartnerService,
    private readonly sales: ManufacturingSalesService,
    private readonly finance: ManufacturingFinanceService,
    private readonly hrm: ManufacturingHrmService,
    private readonly hrmTeam: ManufacturingHrmTeamService,
    private readonly hrmAdvanced: ManufacturingHrmAdvancedService,
    private readonly hrmAtt: ManufacturingHrmAttendanceService,
    private readonly reports: ManufacturingReportsService,
    private readonly uploads: ManufacturingUploadService,
    private readonly auth: AuthService,
    private readonly warehouse: ManufacturingWarehouseService,
    private readonly branches: ManufacturingBranchService,
    private readonly branchIncentives: ManufacturingBranchIncentiveService,
    private readonly branchAudits: ManufacturingBranchAuditService,
    private readonly branchReports: ManufacturingBranchReportsService,
    private readonly branchOps: ManufacturingBranchOpsService,
    private readonly branchDiscount: ManufacturingBranchDiscountService,
    private readonly branchCounter: ManufacturingBranchCounterService,
    private readonly voiceBilling: ManufacturingVoiceBillingService,
    private readonly aiService: AiService,
    private readonly devWipe: ManufacturingDevWipeService,
    private readonly employeeMovements: ManufacturingEmployeeMovementService,
    private readonly fgLabels: ManufacturingFgLabelService,
    private readonly retailSaleReturns: ManufacturingRetailSaleReturnService,
    private readonly paymentCollect: ManufacturingPaymentCollectService,
  ) {}

  @Public()
  @Get('public/login-scope')
  @ApiOperation({ summary: 'Resolve manufacturing tenant for browser host (white-label ERP login)' })
  async manufacturingLoginScope(@Req() req: Request) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .split(':')[0]
      .trim()
      .toLowerCase();
    return this.mfg.getManufacturingLoginScope(host);
  }

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manufacturing desk login (mobile + MPIN)' })
  async login(@Body() dto: ManufacturingLoginDto, @Req() req: Request) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .split(':')[0]
      .trim()
      .toLowerCase();
    const tenantId = dto.tenantId?.trim() || (await this.mfg.resolveManufacturingLoginTenantId(host));
    const result = await this.auth.loginWithMobile(dto, req.ip, req.headers['user-agent'], {
      industryCode: 'MANUFACTURING',
      tenantId,
    });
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

  @Get('dashboard/packing-output')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'Plant packing output (honey kg from packing runs) for a date range' })
  packingOutputSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return this.mfg.packingOutputSummary(ctx.tenantId, from?.slice(0, 10) ?? today, to?.slice(0, 10) ?? today);
  }

  @Get('my-retail-branches')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.branch.stock_request',
    'manufacture.hrm.attendance.self',
    'manufacture.expense.manage',
  )
  listMyRetailBranches(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.branches.listMyRetailBranches(ctx.tenantId, user.id, user.permissions ?? []);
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

  @Get('dev/data-wipe')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Dev/staging only — whether manufacturing data wipe UI is enabled' })
  devDataWipeStatus() {
    return { enabled: this.devWipe.isUiEnabled() };
  }

  @Post('dev/wipe-manufacturing-data')
  @RequirePermissions('manufacture.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Dev/staging only — wipe manufacturing operational data, keep owner mobile login',
  })
  async devWipeManufacturingData(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { password?: string; confirmPhrase?: string },
  ) {
    if (body.confirmPhrase !== 'WIPE ALL MFG DATA') {
      throw new BadRequestException('Type confirmPhrase exactly: WIPE ALL MFG DATA');
    }
    if (!body.password?.trim()) {
      throw new BadRequestException('password is required');
    }
    return this.devWipe.wipeTenantManufacturingData(ctx.tenantId, body.password.trim());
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
  @RequireAnyPermissions('manufacture.manage', 'manufacture.po')
  createProcurement(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateProcurementDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.createProcurement(ctx.tenantId, dto, user.id);
  }

  @Post('procurement/:id/approve')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Approve OCR / pending purchase — posts stock & vendor ledger' })
  approveProcurement(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.approveProcurement(ctx.tenantId, id, user.id);
  }

  @Get('procurement/due-payables')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'Credit purchases with balance due — payment reminders' })
  procurementDuePayables(@GetTenantContext() ctx: TenantContext) {
    return this.mfg.listProcurementDuePayables(ctx.tenantId);
  }

  @Post('procurement/scan-invoice')
  @RequireAnyPermissions('ai.ocr.use', 'manufacture.manage', 'manufacture.po')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload purchase bill PDF/image — AI OCR draft for verification' })
  scanProcurementInvoice(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.aiService.scanPurchaseInvoice(ctx, file);
  }

  @Post('procurement/document-uploads')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.po')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Store purchase bill PDF/image for audit trail' })
  async uploadProcurementDocument(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const saved = await this.uploads.saveExpenseReceipt(file, ctx.tenantId);
    return saved;
  }

  @Get('inventory/outlet-overview')
  @RequirePermissions('manufacture.read')
  inventoryOutletOverview(@GetTenantContext() ctx: TenantContext) {
    return this.warehouse.retailOutletStockOverview(ctx.tenantId);
  }

  @Get('inventory')
  @RequirePermissions('manufacture.read')
  inventory(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind?: ManufactureProductKind,
    @Query('legalEntityId') legalEntityId?: string,
    @Query('tenantBrandId') tenantBrandId?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('locationScope') locationScope?: 'all' | 'factory' | 'outlet',
    @Query('salesDays') salesDays?: string,
  ) {
    const days = salesDays ? Math.min(90, Math.max(1, parseInt(salesDays, 10) || 1)) : 1;
    return this.mfg.listInventory(ctx.tenantId, kind, {
      legalEntityId,
      tenantBrandId,
      retailBranchId,
      locationScope: locationScope ?? 'all',
      salesDays: days,
    });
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
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.accounting.gstSummary(ctx.tenantId, from, to, scoped);
  }

  @Get('gst/gstr1')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GSTR-1 outward supplies summary (B2B/B2C/HSN)' })
  gstr1Summary(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.accounting.gstr1Summary(ctx.tenantId, from, to, scoped);
  }

  @Get('gst/gstr1.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-1 CSV for GST portal offline tool' })
  async gstr1Csv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    const file = await this.accounting.gstr1Csv(ctx.tenantId, from, to, scoped);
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
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    const file = await this.accounting.gstr1B2bCsv(ctx.tenantId, from, to, scoped);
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
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    const file = await this.accounting.gstr1HsnCsv(ctx.tenantId, from, to, scoped);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/gstr2')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GSTR-2 inward supplies & ITC summary' })
  gstr2Summary(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.accounting.gstr2Summary(ctx.tenantId, from, to, scoped);
  }

  @Get('gst/gstr2.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-2 CSV for portal' })
  async gstr2Csv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    const file = await this.accounting.gstr2Csv(ctx.tenantId, from, to, scoped);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/gstr3b')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GSTR-3B summary — output vs ITC vs net payable' })
  gstr3bSummary(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.accounting.gstr3bSummary(ctx.tenantId, from, to, scoped);
  }

  @Get('gst/gstr3b.csv')
  @RequirePermissions('manufacture.ledger')
  @ApiOperation({ summary: 'GSTR-3B summary CSV' })
  async gstr3bCsv(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    const file = await this.accounting.gstr3bCsv(ctx.tenantId, from, to, scoped);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('gst/compliance-overview')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'GST compliance dashboard — outward/inward/net + CA filing steps' })
  gstComplianceOverview(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.accounting.gstComplianceOverview(ctx.tenantId, from, to, scoped);
  }

  @Get('branches/stock-valuation')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read', 'manufacture.ledger')
  @ApiOperation({ summary: 'Branch & warehouse closing stock value (books schedule)' })
  branchStockValuation(@GetTenantContext() ctx: TenantContext) {
    return this.warehouse.branchStockValuation(ctx.tenantId);
  }

  @Get('branches/stock-valuation.csv')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.warehouse.read')
  @ApiOperation({ summary: 'Branch stock valuation CSV for CA / closing schedule' })
  async branchStockValuationCsv(@Res() res: Response, @GetTenantContext() ctx: TenantContext) {
    const file = await this.warehouse.branchStockValuationCsv(ctx.tenantId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('warehouses')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read')
  warehouses(@GetTenantContext() ctx: TenantContext) {
    return this.warehouse.listWarehouses(ctx.tenantId);
  }

  @Get('warehouses/branches')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read')
  warehouseBranches(@GetTenantContext() ctx: TenantContext) {
    return this.warehouse.listBranches(ctx.tenantId);
  }

  @Get('warehouses/business-units')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read')
  warehouseBusinessUnits(@GetTenantContext() ctx: TenantContext) {
    return this.warehouse.listBusinessUnits(ctx.tenantId);
  }

  @Get('warehouses/transit-hubs')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read')
  transitHubs(@GetTenantContext() ctx: TenantContext) {
    return this.warehouse.listTransitHubs(ctx.tenantId);
  }

  @Get('warehouses/:id')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read')
  getWarehouse(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouse.getWarehouse(ctx.tenantId, id);
  }

  @Get('warehouses/:id/stock')
  @RequireAnyPermissions('manufacture.read', 'manufacture.warehouse.read')
  @ApiOperation({ summary: 'Warehouse stock — optional kind=FINISHED_GOOD for stock transfer' })
  getWarehouseStock(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind?: ManufactureProductKind,
  ) {
    return this.warehouse.getWarehouseStock(ctx.tenantId, id, kind);
  }

  @Post('products/images/uploads')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Upload product or variant image' })
  uploadProductImage(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.saveProductImage(file, ctx.tenantId);
  }

  @Post('warehouses')
  @RequirePermissions('manufacture.warehouse.manage')
  createWarehouse(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgWarehouseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.createWarehouse(ctx.tenantId, dto, user.id);
  }

  @Put('warehouses/:id')
  @RequirePermissions('manufacture.warehouse.manage')
  updateWarehouse(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgWarehouseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.updateWarehouse(ctx.tenantId, id, dto, user.id);
  }

  @Delete('warehouses/:id')
  @RequirePermissions('manufacture.warehouse.manage')
  deleteWarehouse(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.deleteWarehouse(ctx.tenantId, id, user.id);
  }

  @Put('warehouses/:id/profile')
  @RequirePermissions('manufacture.warehouse.manage')
  updateWarehouseProfile(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgWarehouseProfileDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.updateWarehouseProfile(ctx.tenantId, id, dto, user.id);
  }

  @Get('stock-transfers')
  @RequireAnyPermissions('manufacture.warehouse.read', 'manufacture.warehouse.transfer')
  listStockTransfers(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.warehouse.listTransfers(ctx.tenantId, status, warehouseId);
  }

  @Get('stock-transfers/:id')
  @RequireAnyPermissions('manufacture.warehouse.read', 'manufacture.warehouse.transfer')
  getStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouse.getTransfer(ctx.tenantId, id);
  }

  @Get('stock-transfers/:id/print')
  @RequireAnyPermissions('manufacture.warehouse.read', 'manufacture.warehouse.transfer')
  printStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('layout') layout?: string,
    @Query('format') format?: string,
    @Query('orientation') orientation?: string,
  ) {
    return this.warehouse.getStockTransferPrint(
      ctx.tenantId,
      id,
      layout ?? format,
      orientation,
    );
  }

  @Post('stock-transfers/bulk-approve')
  @RequirePermissions('manufacture.warehouse.transfer.approve')
  bulkApproveStockTransfers(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { ids?: string[]; reorderDraftsOnly?: boolean; autoDispatch?: boolean },
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.bulkApproveDraftTransfers(ctx.tenantId, body, user.id);
  }

  @Post('stock-transfers/preview')
  @RequirePermissions('manufacture.warehouse.transfer')
  previewStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: PreviewMfgStockTransferDto,
  ) {
    return this.warehouse.previewTransfer(
      ctx.tenantId,
      dto.fromWarehouseId,
      dto.toWarehouseId,
      dto.lines,
    );
  }

  @Post('stock-transfers')
  @RequirePermissions('manufacture.warehouse.transfer')
  async createStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgStockTransferDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    let toWarehouseId = dto.toWarehouseId;
    if (dto.toRetailBranchId) {
      toWarehouseId = await this.branches.ensureRetailBranchWarehouse(
        ctx.tenantId,
        dto.toRetailBranchId,
        user.id,
      );
    }
    if (!toWarehouseId) {
      throw new BadRequestException('Select destination warehouse or retail branch');
    }
    const { toRetailBranchId: _drop, ...rest } = dto;
    return this.warehouse.createTransfer(
      ctx.tenantId,
      { ...rest, toWarehouseId },
      user.id,
    );
  }

  @Put('stock-transfers/:id')
  @RequirePermissions('manufacture.warehouse.transfer')
  updateStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgStockTransferDto,
  ) {
    return this.warehouse.updateTransfer(ctx.tenantId, id, dto);
  }

  @Post('stock-transfers/:id/approve')
  @RequirePermissions('manufacture.warehouse.transfer.approve')
  approveStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.approveTransfer(ctx.tenantId, id, user.id);
  }

  @Post('stock-transfers/:id/dispatch')
  @RequirePermissions('manufacture.warehouse.transfer')
  dispatchStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DispatchMfgStockTransferDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.dispatchTransfer(ctx.tenantId, id, dto, user.id);
  }

  @Post('stock-transfers/:id/receive')
  @RequirePermissions('manufacture.warehouse.receive')
  receiveStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.receiveTransfer(ctx.tenantId, id, user.id);
  }

  @Post('stock-transfers/:id/cancel')
  @RequirePermissions('manufacture.warehouse.transfer')
  cancelStockTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.cancelTransfer(ctx.tenantId, id, user.id);
  }

  @Public()
  @Get('stock-transfers/track/:token')
  @ApiOperation({ summary: 'Driver track session — public link from dispatch SMS/WhatsApp' })
  getDriverTrackSession(@Param('token') token: string) {
    return this.warehouse.getDriverTrackSession(token);
  }

  @Public()
  @Post('stock-transfers/track/ping')
  @ApiOperation({ summary: 'Driver GPS ping from mobile web (location permission)' })
  pingDriverLocation(@Body() dto: DriverTrackLocationDto) {
    return this.warehouse.recordDriverLocation(dto);
  }

  @Get('branches/config')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage')
  getBranchConfig(@GetTenantContext() ctx: TenantContext) {
    return this.branches.getBranchConfig(ctx.tenantId);
  }

  @Put('branches/config')
  @RequirePermissions('manufacture.manage')
  updateBranchConfig(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: UpdateMfgBranchConfigDto,
  ) {
    return this.branches.updateBranchConfig(ctx.tenantId, dto);
  }

  @Get('retail-branches')
  @RequireAnyPermissions(
    'manufacture.read',
    'manufacture.manage',
    'manufacture.sales.read',
    'manufacture.ledger',
    'manufacture.reports',
    'manufacture.branch.manage',
  )
  listRetailBranches(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
  ) {
    return this.branches.listRetailBranches(ctx.tenantId, status);
  }

  @Get('retail-branches/reports/sales')
  @RequireAnyPermissions(
    'manufacture.reports',
    'manufacture.sales.read',
    'manufacture.manage',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  retailBranchSalesReport(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('mineOnly') mineOnly?: string,
    @Query('createdBy') createdBy?: string,
  ) {
    return this.branches.branchSalesReport(ctx.tenantId, {
      branchId,
      from,
      to,
      createdBy: mineOnly === 'true' ? user.id : createdBy?.trim() || undefined,
    });
  }

  @Get('catalog/variant-display')
  @RequireAnyPermissions(
    'manufacture.read',
    'manufacture.manage',
    'manufacture.sales.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.reports',
  )
  catalogVariantDisplay(@GetTenantContext() ctx: TenantContext, @Query('ids') ids?: string) {
    const variantIds = (ids ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.branchOps.getVariantCatalogDisplay(ctx.tenantId, variantIds);
  }

  @Get('retail-branches/dashboard')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage', 'manufacture.sales.read')
  retailBranchDashboard(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.dashboard(ctx.tenantId);
  }

  @Get('retail-branches/analytics')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.read')
  retailBranchAnalytics(@GetTenantContext() ctx: TenantContext) {
    return this.branchReports.branchAnalytics(ctx.tenantId);
  }

  @Get('retail-branches/:id/analytics')
  @RequireAnyPermissions(
    'manufacture.reports',
    'manufacture.manage',
    'manufacture.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  retailBranchAnalyticsById(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchReports.branchAnalyticsForBranch(ctx.tenantId, id);
  }

  @Get('retail-branches/deploy-readiness')
  @RequirePermissions('manufacture.manage')
  retailBranchDeployReadiness(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.deployReadiness(ctx.tenantId);
  }

  @Get('retail-branches/runbook')
  @RequirePermissions('manufacture.manage')
  retailBranchRunbook(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.productionRunbook(ctx.tenantId);
  }

  @Get('retail-branches/filing-calendar')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.read')
  retailBranchFilingCalendar(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.filingCalendar(ctx.tenantId);
  }

  @Get('retail-branches/filing-calendar.ics')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.read')
  async retailBranchFilingCalendarIcs(
    @GetTenantContext() ctx: TenantContext,
    @Res() res: Response,
  ) {
    const file = await this.branchOps.filingCalendarIcal(ctx.tenantId);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.ics);
  }

  @Get('retail-branches/reports/gstr1-consolidated.json')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger')
  retailBranchConsolidatedGstr1Json(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
  ) {
    return this.branchReports.consolidatedGstr1JsonExport(ctx.tenantId, month);
  }

  @Post('retail-branches/commission-finalize')
  @RequirePermissions('manufacture.manage')
  retailBranchCommissionFinalize(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchIncentives.finalizeAllPartnerCommissions(ctx.tenantId, month, user.id);
  }

  @Get('retail-branches/partner-scorecards')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.read')
  retailBranchPartnerScorecards(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month?: string,
  ) {
    return this.branchReports.partnerScorecards(ctx.tenantId, month);
  }

  @Get('retail-branches/health-alerts')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage', 'manufacture.reports')
  retailBranchHealthAlerts(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.getHealthAlerts(ctx.tenantId);
  }

  @Get('retail-branches/transfer-planner')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage', 'inventory.stock.read')
  retailBranchTransferPlanner(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.transferPlanner(ctx.tenantId);
  }

  @Get('retail-branches/reports/budget-vs-actual')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.read')
  retailBranchBudgetVsActual(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month?: string,
  ) {
    return this.branchReports.budgetVsActual(ctx.tenantId, month);
  }

  @Put('retail-branches/reports/branch-budgets')
  @RequirePermissions('manufacture.manage')
  retailBranchBudgetsUpdate(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: UpdateMfgBranchBudgetsDto,
  ) {
    return this.branches.updateBranchBudgets(ctx.tenantId, body.budgets);
  }

  @Post('retail-branches/digest-email')
  @RequirePermissions('manufacture.manage')
  emailRetailBranchDigest(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { toEmail?: string },
  ) {
    return this.branchReports.emailWeeklyDigest(ctx.tenantId, body.toEmail);
  }

  @Get('retail-branches/reports/gst-filing-pack')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger')
  retailBranchGstFilingPack(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
  ) {
    return this.branchReports.gstFilingPack(ctx.tenantId, month);
  }

  @Get('retail-branches/reports/gst-filing-summary')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger', 'manufacture.read')
  retailBranchGstFilingSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
  ) {
    return this.branchReports.gstFilingSummary(ctx.tenantId, month);
  }

  @Post('retail-branches/reports/gst-filing-pack/email')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger')
  emailRetailBranchGstFilingPack(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: EmailMfgGstFilingPackDto,
  ) {
    return this.branchReports.emailGstFilingPack(ctx.tenantId, dto.month, dto.toEmail);
  }

  @Get('retail-branches/reports/comparison')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.read')
  retailBranchComparison(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.branchComparison(ctx.tenantId, from, to);
  }

  @Get('retail-branches/reports/gstr3b-reconciliation')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger')
  retailBranchGstr3bReconciliation(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
  ) {
    return this.branchReports.gstr3bReconciliationHints(ctx.tenantId, month);
  }

  @Get('retail-branches/reports/leaderboard.csv')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage')
  retailBranchLeaderboardCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.exportLeaderboardCsv(ctx.tenantId, from, to);
  }

  @Post('retail-branches/gst-filing-remind')
  @RequirePermissions('manufacture.manage')
  retailBranchGstFilingRemind(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { month?: string; toPhone?: string },
  ) {
    return this.branchOps.notifyGstFilingReminder(ctx.tenantId, body);
  }

  @Get('retail-branches/reports/tds')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage')
  retailBranchTdsReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
  ) {
    return this.branchOps.tdsComplianceReport(ctx.tenantId, month);
  }

  @Get('retail-branches/reports/performance')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage')
  retailBranchPerformanceReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.consolidatedPerformance(ctx.tenantId, from, to);
  }

  @Get('retail-branches/reports/performance.csv')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage')
  retailBranchPerformanceCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.exportPerformanceCsv(ctx.tenantId, from, to);
  }

  @Get('retail-branches/reports/tds.csv')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage')
  retailBranchTdsCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('month') month: string,
  ) {
    return this.branchReports.exportTdsCsv(ctx.tenantId, month);
  }

  @Get('retail-branches/reports/sales.csv')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.sales.read', 'manufacture.manage')
  retailBranchSalesCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.exportSalesCsv(ctx.tenantId, { branchId, from, to });
  }

  @Get('retail-branches/reports/discounts')
  @RequireAnyPermissions(
    'manufacture.reports',
    'manufacture.sales.read',
    'manufacture.manage',
    'manufacture.branch.manage',
    'manufacture.branch.sales',
  )
  retailBranchDiscountReport(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('partnerId') partnerId?: string,
    @Query('mineOnly') mineOnly?: string,
  ) {
    return this.branchDiscount.discountReport(ctx.tenantId, {
      branchId,
      from,
      to,
      employeeId,
      partnerId,
      createdBy: mineOnly === 'true' ? user.id : undefined,
    });
  }

  @Get('retail-branches/reports/discounts.csv')
  @RequireAnyPermissions(
    'manufacture.reports',
    'manufacture.sales.read',
    'manufacture.manage',
    'manufacture.branch.manage',
  )
  async retailBranchDiscountCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('partnerId') partnerId?: string,
  ) {
    const report = await this.branchDiscount.discountReport(ctx.tenantId, {
      branchId,
      from,
      to,
      employeeId,
      partnerId,
    });
    return this.branchDiscount.exportDiscountReportCsv(report);
  }

  @Get('retail-branches/reorder-suggestions')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage', 'inventory.stock.read')
  retailBranchReorderSuggestions(@GetTenantContext() ctx: TenantContext) {
    return this.branchOps.reorderSuggestions(ctx.tenantId);
  }

  @Post('retail-branches/reorder-notify')
  @RequirePermissions('manufacture.manage')
  retailBranchReorderNotify(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { branchId?: string; toPhone?: string },
  ) {
    return this.branchOps.notifyReorderAlert(ctx.tenantId, body);
  }

  @Post('retail-branches/transfer-planner/drafts')
  @RequirePermissions('manufacture.manage')
  retailBranchPlannerTransferDrafts(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: MfgPlannerTransferDraftsDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.createPlannerTransferDrafts(ctx.tenantId, body, user.id);
  }

  @Post('retail-branches/reorder-transfer-drafts')
  @RequirePermissions('manufacture.manage')
  retailBranchReorderTransferDrafts(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: MfgReorderTransferDraftsDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.createReorderTransferDrafts(ctx.tenantId, body, user.id);
  }

  @Get('retail-branches/staff/pending')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage', 'manufacture.hrm.read')
  listPendingBranchStaff(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
  ) {
    return this.branches.listPendingStaff(ctx.tenantId, branchId);
  }

  @Get('retail-branches/stock-damages')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.branch.stock_request')
  listBranchStockDamageClaims(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
  ) {
    return this.branchOps.listStockDamageClaims(ctx.tenantId, branchId, status);
  }

  @Post('retail-branches/stock-requests/:requestId/damage-settlement/approve')
  @RequirePermissions('manufacture.manage')
  approveBranchStockDamageSettlement(
    @GetTenantContext() ctx: TenantContext,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: ApproveMfgStockDamageSettlementDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.approveStockDamageSettlement(ctx.tenantId, requestId, dto, user.id);
  }

  @Get('retail-branches/stock-requests')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.branch.stock_request')
  listBranchStockRequests(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.branchOps.listStockRequests(ctx.tenantId, branchId, status, legalEntityId);
  }

  @Get('retail-branches/discount-codes')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  listRetailDiscountCodes(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
    @Query('includeUsed') includeUsed?: string,
  ) {
    return this.branchDiscount.list(ctx.tenantId, {
      branchId,
      includeUsed: includeUsed === 'true' || includeUsed === '1',
    });
  }

  @Post('retail-branches/discount-codes')
  @RequirePermissions('manufacture.manage')
  createRetailDiscountCode(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateRetailDiscountCodeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchDiscount.create(ctx.tenantId, user.id, dto);
  }

  @Get('retail-branches/:branchId/discount-codes/mine')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.branch.sales')
  listMyRetailDiscountCodes(
    @GetTenantContext() ctx: TenantContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @GetUser() user: AuthenticatedUser,
    @Query('partnerId') partnerId?: string,
    @Query('customerMobile') customerMobile?: string,
    @Query('walkIn') walkIn?: string,
  ) {
    return this.branchDiscount.listForSaleDesk(ctx.tenantId, branchId, user.id, {
      partnerId,
      customerMobile,
      walkIn: walkIn === 'true' || walkIn === '1',
      permissions: user.permissions ?? [],
    });
  }

  @Post('retail-branches/:branchId/discount-codes/validate')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.branch.sales')
  validateRetailDiscountCode(
    @GetTenantContext() ctx: TenantContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: ValidateRetailDiscountCodeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchDiscount.validateForSale(ctx.tenantId, branchId, dto.code, {
      partnerId: dto.partnerId,
      customerMobile: dto.customerMobile,
      actorUserId: user.id,
      permissions: user.permissions ?? [],
    });
  }

  @Post('retail-branches/stock-requests/:requestId/approve')
  @RequirePermissions('manufacture.manage')
  approveBranchStockRequest(
    @GetTenantContext() ctx: TenantContext,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: ApproveMfgBranchStockRequestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.approveStockRequest(ctx.tenantId, requestId, user.id, dto);
  }

  @Post('retail-branches/stock-requests/:requestId/reject')
  @RequirePermissions('manufacture.manage')
  rejectBranchStockRequest(
    @GetTenantContext() ctx: TenantContext,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: RejectMfgBranchStockRequestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.rejectStockRequest(ctx.tenantId, requestId, dto.reason, user.id);
  }

  @Get('retail-branches/:id')
  @RequireAnyPermissions(
    'manufacture.read',
    'manufacture.manage',
    'manufacture.sales.read',
    'manufacture.branch.manage',
  )
  getRetailBranch(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branches.getRetailBranch(ctx.tenantId, id);
  }

  @Get('retail-branches/:id/attendance-geo')
  @RequireAnyPermissions(
    'manufacture.branch.manage',
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
  )
  getRetailBranchAttendanceGeo(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hrmAtt.getRetailBranchAttendanceGeo(ctx.tenantId, id);
  }

  @Get('retail-branches/:id/attendance-desk')
  @RequireAnyPermissions(
    'manufacture.branch.manage',
    'manufacture.hrm.read',
  )
  getRetailBranchAttendanceDesk(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('workDate') workDate?: string,
  ) {
    const day =
      workDate?.trim() ||
      new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    return this.hrmAtt.getRetailBranchAttendanceDesk(ctx.tenantId, id, day);
  }

  @Post('retail-branches/:id/attendance/void-checkout')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.hrm.manage')
  voidBranchAttendanceCheckout(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MfgVoidBranchCheckoutDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.voidBranchCheckout(ctx.tenantId, id, dto, user.id);
  }

  @Post('retail-branches')
  @RequirePermissions('manufacture.manage')
  createRetailBranch(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgRetailBranchDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branches.createRetailBranch(ctx.tenantId, dto as never, user.id);
  }

  @Put('retail-branches/:id')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  updateRetailBranch(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgRetailBranchDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branches.updateRetailBranch(ctx.tenantId, id, dto, user.id);
  }

  @Put('retail-branches/:id/profile')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  updateRetailBranchProfile(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgBranchProfileDto,
  ) {
    return this.branches.updateBranchProfile(ctx.tenantId, id, dto as never);
  }

  @Get('retail-branches/:id/payroll-summary')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  async getRetailBranchPayrollSummary(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const { branch } = await this.branches.getRetailBranch(ctx.tenantId, id);
    const staff = (branch.staff as Array<{ employee?: { id?: string }; approvalStatus?: string }>) ?? [];
    const employeeIds = new Set(
      staff
        .filter((s) => (s.approvalStatus ?? 'ACTIVE') === 'ACTIVE')
        .map((s) => String(s.employee?.id ?? ''))
        .filter(Boolean),
    );
    const preview = await this.hrm.payrollPreview(ctx.tenantId, from, to);
    const lines = preview.lines.filter((l) => employeeIds.has(l.employeeId));
    const totalGross = Math.round(lines.reduce((s, l) => s + l.baseAmount + l.incentives, 0) * 100) / 100;
    const totalDeductions = Math.round(lines.reduce((s, l) => s + l.deductions, 0) * 100) / 100;
    const totalNet = Math.round(lines.reduce((s, l) => s + l.netPay, 0) * 100) / 100;
    return {
      from,
      to,
      periodDays: preview.periodDays,
      totalGross,
      totalDeductions,
      totalNet,
      lines,
    };
  }

  @Post('retail-branches/:id/staff')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.hrm.manage')
  assignRetailBranchStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignMfgRetailBranchStaffDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branches.assignStaff(ctx.tenantId, id, dto as never, user.id, user.permissions);
  }

  @Post('retail-branches/:id/staff/:employeeId/approve')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  approveRetailBranchStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branches.approveStaff(ctx.tenantId, id, employeeId, user.id, user.permissions);
  }

  @Post('retail-branches/:id/staff/:employeeId/reject')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  rejectRetailBranchStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: RejectMfgBranchStaffDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branches.rejectStaff(
      ctx.tenantId,
      id,
      employeeId,
      dto.reason,
      user.id,
      user.permissions,
    );
  }

  @Delete('retail-branches/:id/staff/:employeeId')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  removeRetailBranchStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.branches.removeStaff(ctx.tenantId, id, employeeId);
  }

  @Post('retail-branches/:id/stock-requests/:requestId/receive')
  @RequireAnyPermissions('manufacture.branch.stock_request', 'manufacture.branch.manage', 'manufacture.manage')
  receiveBranchStockRequest(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: ReceiveMfgBranchStockRequestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.receiveStockRequest(
      ctx.tenantId,
      id,
      requestId,
      dto as never,
      user.id,
      user.permissions,
    );
  }

  @Post('retail-branches/:id/stock-requests')
  @RequireAnyPermissions('manufacture.branch.stock_request', 'manufacture.branch.manage', 'manufacture.manage')
  createBranchStockRequest(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMfgBranchStockRequestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.createStockRequest(ctx.tenantId, id, dto as never, user.id, user.permissions);
  }

  @Get('retail-branches/stock-returns')
  @RequireAnyPermissions(
    'manufacture.manage',
    'manufacture.branch.manage',
    'manufacture.branch.stock_request',
    'manufacture.branch.sales',
  )
  listBranchStockReturns(
    @GetTenantContext() ctx: TenantContext,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.branchOps.listStockReturns(ctx.tenantId, branchId, status, legalEntityId);
  }

  @Post('retail-branches/:id/stock-returns')
  @RequireAnyPermissions('manufacture.branch.stock_request', 'manufacture.branch.manage', 'manufacture.manage')
  createBranchStockReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      lines: Array<{ variantId: string; productName?: string; variantName?: string; quantity: number }>;
      notes?: string;
    },
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.createStockReturn(ctx.tenantId, id, body, user.id, user.permissions);
  }

  @Post('retail-branches/stock-returns/:returnId/approve')
  @RequirePermissions('manufacture.manage')
  approveBranchStockReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.approveStockReturn(ctx.tenantId, returnId, user.id, 'manufacturing-hq');
  }

  @Post('retail-branches/stock-returns/:returnId/reject')
  @RequirePermissions('manufacture.manage')
  rejectBranchStockReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() body: { reason: string },
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.rejectStockReturn(ctx.tenantId, returnId, body.reason ?? '', user.id, 'manufacturing-hq');
  }

  @Post('retail-branches/:id/stock-return-transfer')
  @RequireAnyPermissions('manufacture.branch.stock_request', 'manufacture.branch.manage', 'manufacture.manage')
  createBranchStockReturnTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      lines: Array<{ variantId: string; quantity: number; productName?: string }>;
      notes?: string;
    },
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.createBranchStockReturnTransfer(ctx.tenantId, id, body, user.id, user.permissions);
  }

  @Get('retail-branches/:id/incentive-config')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read')
  getBranchIncentiveConfig(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchIncentives.getIncentiveConfig(ctx.tenantId, id);
  }

  @Put('retail-branches/:id/incentive-config')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  updateBranchIncentiveConfig(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgBranchIncentiveConfigDto,
  ) {
    return this.branchIncentives.updateIncentiveConfig(ctx.tenantId, id, dto as never);
  }

  @Get('retail-branches/:id/incentive-runs')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports', 'manufacture.hrm.read')
  listBranchIncentiveRuns(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchIncentives.listIncentiveRuns(ctx.tenantId, id);
  }

  @Post('retail-branches/:id/incentive-runs/calculate')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  calculateBranchIncentiveRun(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CalculateMfgBranchIncentiveDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchIncentives.calculateIncentiveRun(ctx.tenantId, id, dto.month, user.id);
  }

  @Get('retail-branches/incentive-runs/:runId')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports', 'manufacture.hrm.read')
  getBranchIncentiveRun(
    @GetTenantContext() ctx: TenantContext,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.branchIncentives.getIncentiveRun(ctx.tenantId, runId);
  }

  @Post('retail-branches/incentive-runs/:runId/finalize')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  finalizeBranchIncentiveRun(
    @GetTenantContext() ctx: TenantContext,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.branchIncentives.finalizeIncentiveRun(ctx.tenantId, runId);
  }

  @Post('retail-branches/incentive-runs/:runId/push-payroll')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  pushBranchIncentivesToPayroll(
    @GetTenantContext() ctx: TenantContext,
    @Param('runId', ParseUUIDPipe) runId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchIncentives.pushIncentivesToPayroll(ctx.tenantId, runId, user.id);
  }

  @Get('retail-branches/:id/stock')
  @RequireAnyPermissions(
    'manufacture.read',
    'manufacture.manage',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'inventory.stock.read',
  )
  branchStock(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchOps.getBranchStock(ctx.tenantId, id);
  }

  @Get('retail-branches/:id/desk-dashboard')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.read',
    'manufacture.read',
    'manufacture.manage',
  )
  branchDeskDashboard(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchOps.branchDeskDashboard(ctx.tenantId, id);
  }

  @Get('retail-branches/:id/counter/today')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.create',
    'manufacture.manage',
  )
  branchCounterToday(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchCounter.counterToday(ctx.tenantId, id, user.id, user.permissions);
  }

  @Get('retail-branches/:id/counter/pending-settlements')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage')
  branchCounterPendingSettlements(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchCounter.listPendingSettlements(ctx.tenantId, id, user.permissions);
  }

  @Get('retail-branches/:id/counter/sessions')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage')
  branchCounterSessions(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('scope') scope?: 'pending' | 'today' | 'all',
  ) {
    const s = scope === 'today' || scope === 'all' ? scope : 'pending';
    return this.branchCounter.listBranchCounterSessions(ctx.tenantId, id, s, user.permissions);
  }

  @Post('retail-branches/:id/counter/open')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.create',
    'manufacture.manage',
  )
  branchCounterOpen(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OpenRetailBranchCounterDto,
  ) {
    return this.branchCounter.openCounter(ctx.tenantId, id, user.id, dto, user.permissions);
  }

  @Post('retail-branches/:id/counter/close')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.create',
    'manufacture.manage',
  )
  branchCounterClose(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseRetailBranchCounterDto,
  ) {
    return this.branchCounter.closeCounter(ctx.tenantId, id, user.id, dto, user.permissions);
  }

  @Post('retail-branches/:id/counter/settlements/:settlementId/approve')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage')
  branchCounterApproveSettlement(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('settlementId', ParseUUIDPipe) settlementId: string,
    @Body() dto: ApproveRetailBranchCounterSettlementDto,
  ) {
    return this.branchCounter.approveSettlement(
      ctx.tenantId,
      id,
      settlementId,
      user.id,
      dto,
      user.permissions,
    );
  }

  @Get('retail-branches/:id/expenses')
  @RequireAnyPermissions(
    'manufacture.reports',
    'manufacture.manage',
    'manufacture.expense.read',
    'manufacture.expense.manage',
    'manufacture.branch.manage',
  )
  branchExpenses(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.branchExpenses(ctx.tenantId, id, from, to);
  }

  @Get('retail-branches/:id/reports/pl')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage')
  branchPlReport(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.branchPlReport(ctx.tenantId, id, from, to);
  }

  @Get('retail-branches/:id/reports/daily-desk')
  @RequireAnyPermissions(
    'manufacture.reports',
    'manufacture.ledger',
    'manufacture.branch.manage',
    'manufacture.manage',
  )
  branchDailyDesk(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('date') date?: string,
  ) {
    const day =
      date?.slice(0, 10) ??
      new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return this.branchReports.branchDailyDeskReport(ctx.tenantId, id, day);
  }

  @Post('retail-branches/:id/reports/pl/email')
  @RequirePermissions('manufacture.manage')
  emailBranchPlReport(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { to: string; from?: string; toDate?: string },
  ) {
    return this.branchReports.emailBranchPlReport(ctx.tenantId, id, {
      toEmail: body.to,
      from: body.from,
      to: body.toDate,
    });
  }

  @Get('retail-branches/:id/reports/gstr1')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger')
  branchGstr1Slice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.branchReports.branchGstr1Slice(ctx.tenantId, id, from, to);
  }

  @Get('retail-branches/:id/reports/gstr1.json')
  @RequireAnyPermissions('manufacture.reports', 'manufacture.manage', 'manufacture.ledger')
  branchGstr1JsonExport(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('month') month: string,
  ) {
    return this.branchReports.branchGstr1JsonExport(ctx.tenantId, id, month);
  }

  @Get('retail-branches/:id/commission')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.reports')
  branchCommissionStatement(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('month') month: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchIncentives.commissionStatement(ctx.tenantId, id, month, user.id);
  }

  @Get('retail-branches/:id/stock-audits')
  @RequireAnyPermissions(
    'manufacture.manage',
    'manufacture.read',
    'inventory.stock.read',
    'manufacture.branch.audit',
  )
  listBranchStockAudits(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchAudits.listAudits(ctx.tenantId, id);
  }

  @Post('retail-branches/:id/stock-audits')
  @RequireAnyPermissions(
    'manufacture.manage',
    'inventory.stock.read',
    'manufacture.read',
    'manufacture.branch.audit',
  )
  createBranchStockAudit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMfgBranchStockAuditDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchAudits.createAudit(ctx.tenantId, id, dto, user.id);
  }

  @Get('retail-branches/stock-audits/:auditId')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read', 'inventory.stock.read')
  getBranchStockAudit(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
  ) {
    return this.branchAudits.getAudit(ctx.tenantId, auditId);
  }

  @Put('retail-branches/stock-audits/:auditId/lines')
  @RequireAnyPermissions(
    'manufacture.manage',
    'inventory.stock.read',
    'manufacture.read',
    'manufacture.branch.audit',
  )
  updateBranchStockAuditLines(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() dto: UpdateMfgBranchStockAuditLinesDto,
  ) {
    return this.branchAudits.updateAuditLines(ctx.tenantId, auditId, dto.lines as never);
  }

  @Post('retail-branches/stock-audits/:auditId/lines/:lineId/photo-upload')
  @RequireAnyPermissions('manufacture.manage', 'inventory.stock.read', 'manufacture.read')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async uploadBranchAuditLinePhoto(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const doc = await this.uploads.saveBranchDocument(file, ctx.tenantId);
    return this.branchAudits.setLinePhotoUrl(ctx.tenantId, auditId, lineId, doc.url);
  }

  @Post('retail-branches/stock-audits/:auditId/submit')
  @RequireAnyPermissions(
    'manufacture.manage',
    'inventory.stock.read',
    'manufacture.read',
    'manufacture.branch.audit',
  )
  submitBranchStockAudit(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
  ) {
    return this.branchAudits.submitAudit(ctx.tenantId, auditId);
  }

  @Post('retail-branches/stock-audits/:auditId/approve-accounts')
  @RequireAnyPermissions(
    'manufacture.branch.audit.approve.accounts',
    'manufacture.manage',
    'manufacture.expense.approve',
  )
  approveBranchStockAuditAccounts(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @GetUser() user: AuthenticatedUser,
    @Body() body: { waiveDeduction?: boolean },
  ) {
    return this.branchAudits.approveAuditAccountant(
      ctx.tenantId,
      auditId,
      user.id,
      { waiveDeduction: body.waiveDeduction },
    );
  }

  @Post('retail-branches/stock-audits/:auditId/approve-owner')
  @RequireAnyPermissions('manufacture.branch.audit.approve.owner', 'manufacture.manage')
  approveBranchStockAuditOwner(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchAudits.approveAuditOwner(ctx.tenantId, auditId, user.id);
  }

  @Post('retail-branches/stock-audits/:auditId/approve')
  @RequirePermissions('manufacture.manage')
  approveBranchStockAudit(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchAudits.approveAudit(ctx.tenantId, auditId, user.id);
  }

  @Post('retail-branches/stock-audits/:auditId/reject')
  @RequirePermissions('manufacture.manage')
  rejectBranchStockAudit(
    @GetTenantContext() ctx: TenantContext,
    @Param('auditId', ParseUUIDPipe) auditId: string,
    @Body() body: { notes?: string },
  ) {
    return this.branchAudits.rejectAudit(ctx.tenantId, auditId, body.notes);
  }

  @Get('retail-branches/:id/day-closes')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage', 'manufacture.sales.read')
  listBranchDayCloses(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchOps.listDayCloses(ctx.tenantId, id);
  }

  @Post('retail-branches/:id/day-close')
  @RequirePermissions('manufacture.manage')
  closeBranchDay(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseMfgBranchDayDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchOps.closeDay(ctx.tenantId, id, dto, user.id);
  }

  @Post('retail-branches/:id/logo-upload')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadBranchLogo(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const doc = await this.uploads.saveBranchLogo(file, ctx.tenantId);
    await this.branches.setBranchLogo(ctx.tenantId, id, doc.url);
    return doc;
  }

  @Post('retail-branches/:id/profile-document-upload')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async uploadBranchProfileDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('label') label?: string,
  ) {
    const doc = await this.uploads.saveBranchDocument(file, ctx.tenantId);
    const docLabel = label?.trim() || doc.fileName || 'Document';
    await this.branches.addBranchDocument(ctx.tenantId, id, { label: docLabel, url: doc.url });
    return { ...doc, label: docLabel };
  }

  @Delete('retail-branches/:id/profile-documents/:index')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  removeBranchProfileDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index') index: string,
  ) {
    return this.branches.removeBranchDocument(ctx.tenantId, id, Number(index));
  }

  @Post('retail-branches/:id/agreement-upload')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadBranchAgreement(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.saveBranchDocument(file, ctx.tenantId).then(async (doc) => {
      await this.branches.updateRetailBranch(ctx.tenantId, id, { agreementDocUrl: doc.url });
      return doc;
    });
  }

  @Post('retail-branches/:id/staff/:employeeId/agreement-upload')
  @RequirePermissions('manufacture.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async uploadStaffAgreement(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const doc = await this.uploads.saveBranchDocument(file, ctx.tenantId);
    await this.branches.updateStaffAgreement(ctx.tenantId, id, employeeId, doc.url);
    return doc;
  }

  @Get('products')
  @RequireAnyPermissions(
    'manufacture.read',
    'manufacture.manage',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  products(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind?: ManufactureProductKind,
    @Query('rawClass') rawClass?: string,
    @Query('legalEntityId') legalEntityId?: string,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    return this.mfg.listProducts(ctx.tenantId, kind, rawClass, {
      legalEntityId,
      retailBranchId,
    });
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

  @Post('products/:id/clone-brands')
  @RequirePermissions('manufacture.manage')
  cloneProductToBrands(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloneProductToBrandsDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.mfg.cloneFinishedGoodToBrands(ctx.tenantId, id, dto, user.id);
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
  @RequireAnyPermissions(
    'manufacture.grn',
    'manufacture.po',
    'manufacture.po.l1',
    'manufacture.po.l2',
    'manufacture.manage',
    'manufacture.warehouse.receive',
  )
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
    @GetUser() user: AuthenticatedUser,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('entryType') entryType?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.procureV2.getPartnerLedger(ctx.tenantId, partnerId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      dateFrom: dateFrom?.trim() || undefined,
      dateTo: dateTo?.trim() || undefined,
      entryType: entryType?.trim() || undefined,
      legalEntityId: scoped,
    });
  }

  @Get('partners/:partnerId/ledger/statement')
  @RequirePermissions('manufacture.ledger')
  partnerLedgerStatement(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.procureV2.getPartnerLedgerStatement(ctx.tenantId, partnerId, {
      dateFrom: dateFrom?.trim() || undefined,
      dateTo: dateTo?.trim() || undefined,
      legalEntityId: scoped,
    });
  }

  @Post('partners/:partnerId/ledger/share-whatsapp')
  @RequirePermissions('manufacture.ledger')
  sharePartnerLedgerWhatsApp(
    @GetTenantContext() ctx: TenantContext,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() body: { dateFrom?: string; dateTo?: string },
  ) {
    return this.procureV2.sharePartnerLedgerWhatsApp(ctx.tenantId, partnerId, {
      dateFrom: body?.dateFrom?.trim() || undefined,
      dateTo: body?.dateTo?.trim() || undefined,
    });
  }

  @Get('partners')
  @RequireAnyPermissions('manufacture.read', 'manufacture.branch.sales', 'manufacture.manage')
  listPartners(
    @GetTenantContext() ctx: TenantContext,
    @Query('kind') kind?: MfgPartnerKind | 'all',
    @Query('group') group?: 'suppliers' | 'customers',
    @Query('search') search?: string,
    @Query('overCredit') overCredit?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('groupInternal') groupInternal?: string,
  ) {
    return this.partners.listPartners(ctx.tenantId, {
      kind: kind ?? 'all',
      group,
      search,
      overCredit: overCredit === 'true',
      activeOnly: activeOnly !== 'false',
      groupInternal: groupInternal === 'true',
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
    @Query('name') name?: string,
  ) {
    return this.partners.previewPartnerCode(ctx.tenantId, kind, name);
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

  @Post('partners/quick-customer')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.sales')
  quickCreateCustomer(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: QuickMfgCustomerDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partners.quickCreateCustomer(ctx, dto, user.id);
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

  @Get('finance/payment-collect/settings')
  @RequirePermissions('manufacture.manage')
  getPaymentCollectSettings(@GetTenantContext() ctx: TenantContext) {
    return this.paymentCollect.getSettings(ctx.tenantId);
  }

  @Get('finance/payment-collect/desk')
  @RequireAnyPermissions(
    'manufacture.sales.create',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.manage',
  )
  getPaymentCollectDesk(@GetTenantContext() ctx: TenantContext) {
    return this.paymentCollect.getDeskConfig(ctx.tenantId);
  }

  @Patch('finance/payment-collect/settings')
  @RequirePermissions('manufacture.manage')
  updatePaymentCollectSettings(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: {
      cashfree?: { sandbox?: boolean; clientId?: string; clientSecret?: string };
      cashfreeSandboxTest?: { clientId?: string; clientSecret?: string; clearSecret?: boolean };
      legalEntityId?: string;
      legalEntityCashfree?: { sandbox?: boolean; clientId?: string; clientSecret?: string };
      useOneCashfreeForAll?: boolean;
      upiDynamicQrEnabled?: boolean;
      upiPaymentLinkEnabled?: boolean;
      paymentGatewayEnabled?: boolean;
    },
  ) {
    return this.paymentCollect.updateSettings(ctx.tenantId, body);
  }

  @Get('finance/payment-collect/cashfree/health')
  @RequirePermissions('manufacture.manage')
  cashfreePgHealth(@GetTenantContext() ctx: TenantContext) {
    return this.paymentCollect.cashfreeHealth(ctx.tenantId);
  }

  @Post('finance/payment-collect/cashfree/test-upi-qr')
  @RequirePermissions('manufacture.manage')
  testCashfreeUpiQr(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { amountInr?: number; legalEntityId?: string },
  ) {
    return this.paymentCollect.testCashfreeUpiQr(ctx.tenantId, body ?? {});
  }

  @Post('finance/payment-collect/cashfree/test-payment-link')
  @RequirePermissions('manufacture.manage')
  testCashfreePaymentLink(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { amountInr?: number; legalEntityId?: string },
  ) {
    return this.paymentCollect.testCashfreePaymentLink(ctx.tenantId, body ?? {});
  }

  @Post('finance/payment-collect/cashfree/test-desk-paths')
  @RequirePermissions('manufacture.manage')
  testDeskCollectionPaths(
    @GetTenantContext() ctx: TenantContext,
    @Body() body: { amountInr?: number; legalEntityId?: string },
  ) {
    return this.paymentCollect.testDeskCollectionPaths(ctx.tenantId, body ?? {});
  }

  @Post('finance/payment-collect/cashfree/probe')
  @RequirePermissions('manufacture.manage')
  probeCashfreeKeys(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: {
      target: 'default' | 'sandboxTest';
      clientId?: string;
      clientSecret?: string;
      sandbox?: boolean;
      testUpiQr?: boolean;
      sandboxTestClientId?: string;
      sandboxTestClientSecret?: string;
    },
  ) {
    return this.paymentCollect.probeCashfreeKeys(ctx.tenantId, body);
  }

  @Get('finance/payment-collect/pg-ui/settings')
  @RequirePermissions('manufacture.manage')
  getPgUiSettings(@GetTenantContext() ctx: TenantContext) {
    return this.paymentCollect.getPgUiSettings(ctx.tenantId);
  }

  @Patch('finance/payment-collect/pg-ui/settings')
  @RequirePermissions('manufacture.manage')
  patchPgUiSettings(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: {
      activeEnv?: 'production' | 'sandbox';
      oneAccountForAll?: boolean;
      oneRazorpayForAll?: boolean;
      paymentGatewayEnabled?: boolean;
      provider?: 'razorpay' | 'cashfree' | 'manual';
      methods?: Partial<Record<'payment_link' | 'dynamic_qr' | 'manual_upi', boolean>>;
    },
  ) {
    return this.paymentCollect.patchPgUiSettings(ctx.tenantId, body);
  }

  @Put('finance/payment-collect/pg-ui/razorpay-keys')
  @RequirePermissions('manufacture.manage')
  putPgUiRazorpayKeys(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: { keyId: string; keySecret?: string; webhookSecret?: string; companyId?: string },
  ) {
    return this.paymentCollect.putPgUiRazorpayKeys(ctx.tenantId, body ?? {});
  }

  @Post('finance/payment-collect/pg-ui/razorpay-keys/verify')
  @RequirePermissions('manufacture.manage')
  verifyPgUiRazorpayKeys(
    @GetTenantContext() ctx: TenantContext,
    @Body() body?: { companyId?: string },
  ) {
    return this.paymentCollect.verifyPgUiRazorpayKeys(ctx.tenantId, body?.companyId);
  }

  @Put('finance/payment-collect/pg-ui/keys/:env')
  @RequirePermissions('manufacture.manage')
  putPgUiKeys(
    @GetTenantContext() ctx: TenantContext,
    @Param('env') env: string,
    @Body() body: { clientId: string; clientSecret?: string; companyId?: string },
  ) {
    if (env !== 'production' && env !== 'sandbox') {
      throw new BadRequestException('env must be production or sandbox');
    }
    return this.paymentCollect.putPgUiKeys(ctx.tenantId, env, body);
  }

  @Post('finance/payment-collect/pg-ui/keys/:env/verify')
  @RequirePermissions('manufacture.manage')
  verifyPgUiKeys(@GetTenantContext() ctx: TenantContext, @Param('env') env: string) {
    if (env !== 'production' && env !== 'sandbox') {
      throw new BadRequestException('env must be production or sandbox');
    }
    return this.paymentCollect.verifyPgUiKeys(ctx.tenantId, env);
  }

  @Post('finance/payment-collect/pg-ui/razorpay/test-qr')
  @RequirePermissions('manufacture.manage')
  runPgUiRazorpayTestQr(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: { amountInr?: number; companyId?: string; confirmLive?: boolean },
  ) {
    return this.paymentCollect.testRazorpayUpiQr(ctx.tenantId, body ?? {});
  }

  @Get('finance/payment-collect/pg-ui/razorpay/test-status')
  @RequirePermissions('manufacture.manage')
  getPgUiRazorpayTestStatus(
    @GetTenantContext() ctx: TenantContext,
    @Query('orderId') orderId: string,
    @Query('qrId') qrId?: string,
    @Query('paymentLinkId') paymentLinkId?: string,
  ) {
    if (!orderId?.trim()) throw new BadRequestException('orderId query required');
    return this.paymentCollect.getPgUiRazorpayTestStatus(
      ctx.tenantId,
      orderId.trim(),
      qrId,
      paymentLinkId,
    );
  }

  @Post('finance/payment-collect/pg-ui/test')
  @RequirePermissions('manufacture.manage')
  runPgUiTest(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: {
      path: 'payment_link' | 'dynamic_qr' | 'webhook' | 'manual_upi';
      amount: number;
      company: string;
      keyset: 'sandbox' | 'live';
      confirmLive?: boolean;
    },
  ) {
    return this.paymentCollect.runPgUiTest(ctx.tenantId, body);
  }

  @Get('finance/payment-collect/pg-ui/test/status')
  @RequirePermissions('manufacture.manage')
  getPgUiTestStatus(@GetTenantContext() ctx: TenantContext, @Query('link') link: string) {
    if (!link?.trim()) throw new BadRequestException('link query required');
    return this.paymentCollect.getPgUiTestStatus(ctx.tenantId, link.trim());
  }

  @Post('finance/payment-collect/cashfree/retail-upi-qr')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  async createRetailCashfreeUpiQr(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body()
    body: {
      retailBranchId: string;
      amountInr: number;
      customerMobile?: string;
      customerName?: string;
    },
  ) {
    await this.branches.assertBranchSalesAccess(
      ctx.tenantId,
      body.retailBranchId,
      user.id,
      user.permissions,
    );
    return this.paymentCollect.createRetailUpiQr(ctx.tenantId, body);
  }

  @Get('finance/payment-collect/cashfree/orders/:orderId')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  getCashfreeOrderStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('orderId') orderId: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.paymentCollect.getCashfreeOrderStatus(ctx.tenantId, orderId, legalEntityId);
  }

  @Post('finance/payment-collect/razorpay/create-order')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  async createRazorpayCollectOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body()
    body: {
      retailBranchId: string;
      amountInr: number;
      customerMobile?: string;
      customerName?: string;
    },
  ) {
    if (!body?.retailBranchId) {
      throw new BadRequestException('retailBranchId is required');
    }
    await this.branches.assertBranchSalesAccess(
      ctx.tenantId,
      body.retailBranchId,
      user.id,
      user.permissions,
    );
    return this.paymentCollect.createRazorpayOrder(ctx.tenantId, body);
  }

  @Post('finance/payment-collect/razorpay/verify')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  verifyRazorpayCollect(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: {
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
    },
  ) {
    return this.paymentCollect.verifyRazorpayCheckout(ctx.tenantId, body);
  }

  @Get('finance/payment-collect/razorpay/orders/:orderId')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  getRazorpayCollectOrderStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('orderId') orderId: string,
    @Query('paymentLinkId') paymentLinkId?: string,
    @Query('qrId') qrId?: string,
  ) {
    return this.paymentCollect.getRazorpayOrderStatus(
      ctx.tenantId,
      orderId,
      paymentLinkId,
      qrId,
    );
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

  @Get('finance/cash-discount-slabs')
  @RequirePermissions('manufacture.read')
  listCashDiscountSlabs(@GetTenantContext() ctx: TenantContext) {
    return this.finance.listCashDiscountSlabs(ctx.tenantId);
  }

  @Post('finance/cash-discount-slabs')
  @RequirePermissions('manufacture.manage')
  createCashDiscountSlab(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgCashDiscountSlabDto,
  ) {
    return this.finance.createCashDiscountSlab(ctx.tenantId, dto);
  }

  @Patch('finance/cash-discount-slabs/:id')
  @RequirePermissions('manufacture.manage')
  updateCashDiscountSlab(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgCashDiscountSlabDto,
  ) {
    return this.finance.updateCashDiscountSlab(ctx.tenantId, id, dto);
  }

  @Get('finance/settlement-example')
  @RequirePermissions('manufacture.read')
  settlementExample(
    @GetTenantContext() ctx: TenantContext,
    @Query('amount') amount?: string,
    @Query('planId') planId?: string,
  ) {
    const parsed = amount ? Number(amount) : 100_000;
    return this.finance.buildSettlementExample(
      ctx.tenantId,
      Number.isFinite(parsed) ? parsed : 100_000,
      planId,
    );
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

  @Get('finance/partners/:partnerId/interest-summary')
  @RequirePermissions('manufacture.read')
  partnerInterestSummary(
    @GetTenantContext() ctx: TenantContext,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ) {
    return this.finance.getPartnerInterestSummary(ctx.tenantId, partnerId);
  }

  @Post('finance/partners/:partnerId/interest/settle')
  @RequirePermissions('manufacture.manage')
  settlePartnerInterest(
    @GetTenantContext() ctx: TenantContext,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: SettlePartnerInterestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.finance.settlePartnerInterest(ctx.tenantId, partnerId, dto, user.id);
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

  @Post('finance/schemes/reprocess-bill/:billId')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Re-run scheme reward progress for a supply bill (idempotent)' })
  reprocessSchemeBill(
    @GetTenantContext() ctx: TenantContext,
    @Param('billId', ParseUUIDPipe) billId: string,
  ) {
    return this.finance.reprocessSchemeProgressForBill(ctx.tenantId, billId);
  }

  @Post('finance/partners/:partnerId/apply-scheme-rewards')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Apply open scheme rewards to oldest due bills (FIFO)' })
  applyPartnerSchemeRewards(
    @GetTenantContext() ctx: TenantContext,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.finance.autoApplyOpenSchemeRewards(ctx.tenantId, partnerId, undefined, user.id);
  }

  @Post('finance/partners/:partnerId/apply-wallet')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Apply wallet credit (partial or full) to one open bill' })
  applyPartnerWallet(
    @GetTenantContext() ctx: TenantContext,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: ApplyPartnerWalletDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.finance.applyPartnerWalletToBill(ctx.tenantId, partnerId, dto, user.id);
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

  @Post('labels/thermal/test')
  @RequireAnyPermissions('manufacture.production', 'manufacture.manage')
  @ApiOperation({ summary: 'Test WiFi label printer (50mm ESC/POS, port 9100 — Seznik / Nivama / Upwade)' })
  async testFgLabelPrinter(@Body() dto: FgUnitLabelThermalPrintDto) {
    const result = await this.fgLabels.printThermal(
      dto.printerUrl,
      {
        productName: dto.productName || 'Test Honey 250g',
        batchNo: dto.batchNo || 'BATCH-TEST',
        mrp: dto.mrp ?? 299,
        mfgDate: dto.mfgDate ?? '01/01/26',
        expiryDate: dto.expiryDate ?? '01/01/28',
      },
      1,
    );
    if (!result.ok) throw new BadRequestException(result.error ?? 'Print failed');
    return result;
  }

  @Post('labels/thermal/print')
  @RequireAnyPermissions('manufacture.production', 'manufacture.manage')
  @ApiOperation({ summary: 'Print FG unit label to WiFi thermal printer (API → printer :9100)' })
  async printFgLabelThermal(@Body() dto: FgUnitLabelThermalPrintDto) {
    const result = await this.fgLabels.printThermal(
      dto.printerUrl,
      {
        productName: dto.productName,
        batchNo: dto.batchNo,
        mrp: dto.mrp,
        mfgDate: dto.mfgDate,
        expiryDate: dto.expiryDate,
      },
      dto.copies ?? 1,
    );
    if (!result.ok) throw new BadRequestException(result.error ?? 'Print failed');
    return result;
  }

  @Post('labels/thermal/preview')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'Build ESC/POS bytes for FG label (debug)' })
  previewFgLabelEscPos(@Body() dto: FgUnitLabelBodyDto) {
    const buf = this.fgLabels.buildEscPos(
      {
        productName: dto.productName,
        batchNo: dto.batchNo,
        mrp: dto.mrp,
        mfgDate: dto.mfgDate,
        expiryDate: dto.expiryDate,
      },
      dto.copies ?? 1,
    );
    return { byteLength: buf.length };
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

  @Get('trace/genealogy')
  @RequirePermissions('manufacture.read')
  batchGenealogy(
    @GetTenantContext() ctx: TenantContext,
    @Query('batchId') batchId?: string,
    @Query('rawLotId') rawLotId?: string,
    @Query('tankLotId') tankLotId?: string,
  ) {
    return this.trace.getGenealogy(ctx.tenantId, {
      batchId: batchId?.trim() || undefined,
      rawLotId: rawLotId?.trim() || undefined,
      tankLotId: tankLotId?.trim() || undefined,
    });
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
    @Query('linkedFinishedProductIds') linkedFinishedProductIds?: string,
  ) {
    const ids = linkedFinishedProductIds
      ? linkedFinishedProductIds.split(',').map((s) => s.trim()).filter(Boolean)
      : linkedFinishedProductId
        ? [linkedFinishedProductId]
        : undefined;
    return this.processing.listProcessableCans(ctx.tenantId, ids);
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

  @Post('packing/runs/bulk')
  @RequirePermissions('manufacture.production')
  @ApiOperation({ summary: 'Pack multiple FG recipes from one tank lot (multi-brand session)' })
  createBulkPackingRuns(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateBulkPackingRunsDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.processing.createPackingRunsBulk(ctx.tenantId, dto, user.id);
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

  @Get('sales/internal-desk')
  @RequirePermissions('manufacture.sales.read')
  listInternalChildSupplyDesk(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.listInternalChildSupplyDesk(ctx.tenantId, user.id);
  }

  @Post('sales/bills/:id/repair-child-delivery')
  @RequirePermissions('manufacture.sales.read')
  repairInternalChildDelivery(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sales.repairIcPlantDeliveryForBill(ctx.tenantId, id, user.id);
  }

  @Get('sales/bills')
  @RequirePermissions('manufacture.sales.read')
  listSupplyBills(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('overdue') overdue?: string,
    @Query('partnerId') partnerId?: string,
    @Query('saleChannel') saleChannel?: string,
    @Query('excludeInternal') excludeInternal?: string,
  ) {
    return this.sales.listSupplyBills(ctx.tenantId, {
      status,
      overdue: overdue === 'true',
      partnerId,
      saleChannel,
      excludeInternal: excludeInternal === 'true',
    });
  }

  @Get('sales/bills/:id')
  @RequireAnyPermissions(
    'manufacture.sales.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.manage',
  )
  getSupplyBill(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.sales.getSupplyBill(ctx.tenantId, id);
  }

  @Get('sales/bills/:id/cash-discount-preview')
  @RequirePermissions('manufacture.sales.read')
  cashDiscountPreview(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('paymentDate') paymentDate?: string,
  ) {
    return this.sales.previewCashDiscount(ctx.tenantId, id, paymentDate);
  }

  @Get('sales/bills/:id/settlement-preview')
  @RequirePermissions('manufacture.sales.read')
  settlementPreview(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('paymentDate') paymentDate?: string,
  ) {
    return this.sales.previewSettlement(ctx.tenantId, id, paymentDate);
  }

  @Post('sales/bills')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  createSupplyBill(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgSupplyBillDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.createSupplyBill(ctx, dto, user.id, user.permissions);
  }

  @Get('ai/gemini-health')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  @ApiOperation({ summary: 'Check Gemini API key and model availability for voice billing' })
  geminiHealth() {
    return this.voiceBilling.geminiHealthCheck();
  }

  @Post('sales/voice-transcribe')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  @ApiOperation({ summary: 'Transcribe voice audio only (fast — mobile local billing)' })
  transcribeVoiceBill(
    @Body()
    body: {
      audioBase64: string;
      mimeType?: string;
      catalogHint?: string;
    },
  ) {
    return this.voiceBilling.transcribeVoiceOnly(body);
  }

  @Post('sales/voice-parse')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.branch.sales')
  @ApiOperation({ summary: 'Parse voice/text order into bill lines (Gemini)' })
  parseVoiceBill(
    @GetTenantContext() ctx: TenantContext,
    @Body()
    body: {
      warehouseId: string;
      transcript?: string;
      audioBase64?: string;
      mimeType?: string;
      sessionHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
      currentLines?: Array<{
        variantId: string;
        productName: string;
        quantity: number;
        rate: number;
        uom?: string;
      }>;
      sessionState?: {
        stage: 'items' | 'qty' | 'customer' | 'confirm' | 'payment' | 'done';
        language: 'te' | 'hi' | 'en';
        customerName?: string;
        customerMobile?: string;
        pendingVariantId?: string;
        pendingProductName?: string;
      };
    },
  ) {
    return this.voiceBilling.parseVoiceOrder(ctx.tenantId, body);
  }

  @Post('sales/bills/:id/payments')
  @RequireAnyPermissions(
    'manufacture.sales.collect',
    'manufacture.sales.create',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  recordBillPayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordMfgSupplyBillPaymentDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.recordPayment(ctx, id, dto, user.id, user.permissions);
  }

  @Post('sales/payment-proofs/uploads')
  @RequireAnyPermissions(
    'manufacture.sales.collect',
    'manufacture.sales.create',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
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
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Payments awaiting accounts approval' })
  listPendingPayments(@GetTenantContext() ctx: TenantContext) {
    return this.sales.listPendingPayments(ctx.tenantId);
  }

  @Post('sales/payments/:paymentId/approve')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Approve submitted customer payment' })
  approvePayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.approvePayment(ctx, paymentId, user.id);
  }

  @Post('sales/payments/:paymentId/reject')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Reject submitted customer payment' })
  rejectPayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: RejectMfgPaymentDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.rejectPayment(ctx, paymentId, user.id, dto.reason);
  }

  @Get('retail-branches/:id/sales/bills-for-return')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.read',
    'manufacture.manage',
  )
  searchRetailBillsForReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('phone') phone?: string,
    @Query('billNo') billNo?: string,
    @Query('q') query?: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : undefined;
    return this.branches.searchRetailBillsForReturn(ctx.tenantId, id, {
      phone,
      billNo,
      query,
      limit: Number.isFinite(n) ? n : undefined,
    });
  }

  @Get('retail-branches/:id/sale-returns')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.read',
    'manufacture.manage',
  )
  listRetailSaleReturns(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('status') status?: string,
  ) {
    const st =
      status === 'PENDING_REFUND' || status === 'REFUNDED' || status === 'REJECTED'
        ? status
        : undefined;
    return this.retailSaleReturns.listForBranch(ctx.tenantId, id, st as never);
  }

  @Get('sale-returns/:returnId')
  @RequireAnyPermissions(
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.sales.read',
    'manufacture.manage',
  )
  getRetailSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
  ) {
    return this.retailSaleReturns.getOne(ctx.tenantId, returnId);
  }

  @Post('sales/bills/:id/returns')
  @RequireAnyPermissions('manufacture.branch.sales', 'manufacture.branch.manage', 'manufacture.manage')
  createRetailSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) billId: string,
    @Body() dto: CreateRetailSaleReturnDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.retailSaleReturns.create(ctx.tenantId, billId, dto, user.id);
  }

  @Get('retail-branches/sale-returns')
  @RequirePermissions('manufacture.manage')
  listManufacturingHqSaleReturns(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
  ) {
    const st =
      status === 'PENDING_REFUND' || status === 'REFUNDED' || status === 'REJECTED'
        ? status
        : 'PENDING_REFUND';
    return this.retailSaleReturns.listForManufacturingHq(ctx.tenantId, st as never);
  }

  @Post('retail-branches/sale-returns/:returnId/approve-refund')
  @RequirePermissions('manufacture.manage')
  approveManufacturingHqSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() dto: ApproveRetailSaleRefundDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.retailSaleReturns.approveRefund(
      ctx.tenantId,
      returnId,
      dto,
      user.id,
      'manufacturing-hq',
    );
  }

  @Post('retail-branches/sale-returns/:returnId/reject')
  @RequirePermissions('manufacture.manage')
  rejectManufacturingHqSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() dto: RejectRetailSaleReturnDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.retailSaleReturns.reject(ctx.tenantId, returnId, dto, user.id, 'manufacturing-hq');
  }

  @Post('sale-returns/:returnId/approve-refund')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage', 'manufacture.ledger')
  approveRetailSaleReturnRefund(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() dto: ApproveRetailSaleRefundDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.retailSaleReturns.approveRefund(
      ctx.tenantId,
      returnId,
      dto,
      user.id,
      'branch-manager',
    );
  }

  @Post('sale-returns/:returnId/reject')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage', 'manufacture.ledger')
  rejectRetailSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() dto: RejectRetailSaleReturnDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.retailSaleReturns.reject(ctx.tenantId, returnId, dto, user.id, 'branch-manager');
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

  @Get('gate/preview')
  @RequirePermissions('manufacture.gate.scan')
  @ApiOperation({ summary: 'Preview gate pass before exit approval' })
  previewGatePass(@GetTenantContext() ctx: TenantContext, @Query('token') token: string) {
    return this.sales.previewGatePass(ctx, token);
  }

  @Post('gate/exit-photo/uploads')
  @RequirePermissions('manufacture.gate.scan')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload vehicle / goods exit photo at gate' })
  uploadGateExitPhoto(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.saveGateExitPhoto(file, ctx.tenantId);
  }

  @Post('gate/scan')
  @RequireAnyPermissions('manufacture.gate.scan', 'manufacture.manage')
  scanGatePass(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: ScanMfgGatePassDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.scanGatePass(ctx, dto, user.id);
  }

  @Post('gate/passes/:id/approve')
  @RequireAnyPermissions('manufacture.gate.scan', 'manufacture.manage')
  @ApiOperation({ summary: 'Approve vehicle exit from gate pass list (no QR)' })
  approveGatePassExit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: ApproveMfgGatePassExitDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sales.approveGatePassById(ctx, id, dto, user.id);
  }

  // ─── HRM ────────────────────────────────────────────────────────────────────

  @Get('hrm/roles')
  @RequirePermissions('manufacture.hrm.read')
  listHrmRoles(@GetTenantContext() ctx: TenantContext) {
    return this.hrm.listHrmRoles(ctx.tenantId);
  }

  @Get('hrm/departments')
  @RequirePermissions('manufacture.hrm.read')
  listDepartments(@GetTenantContext() ctx: TenantContext, @Query('activeOnly') activeOnly?: string) {
    return this.hrm.listDepartments(ctx.tenantId, activeOnly === 'true');
  }

  @Post('hrm/departments')
  @RequirePermissions('manufacture.hrm.manage')
  createDepartment(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateMfgDepartmentDto) {
    return this.hrm.createDepartment(ctx.tenantId, dto);
  }

  @Put('hrm/departments/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateDepartment(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgDepartmentDto,
  ) {
    return this.hrm.updateDepartment(ctx.tenantId, id, dto);
  }

  @Delete('hrm/departments/:id')
  @RequirePermissions('manufacture.hrm.manage')
  deleteDepartment(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrm.deleteDepartment(ctx.tenantId, id);
  }

  @Get('hrm/designations')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  listDesignations(
    @GetTenantContext() ctx: TenantContext,
    @Query('departmentId') departmentId?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.hrm.listDesignations(ctx.tenantId, departmentId, activeOnly === 'true');
  }

  @Post('hrm/designations')
  @RequirePermissions('manufacture.hrm.manage')
  createDesignation(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateMfgDesignationDto) {
    return this.hrm.createDesignation(ctx.tenantId, dto);
  }

  @Put('hrm/designations/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateDesignation(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgDesignationDto,
  ) {
    return this.hrm.updateDesignation(ctx.tenantId, id, dto);
  }

  @Delete('hrm/designations/:id')
  @RequirePermissions('manufacture.hrm.manage')
  deleteDesignation(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrm.deleteDesignation(ctx.tenantId, id);
  }

  @Get('hrm/shifts')
  @RequirePermissions('manufacture.hrm.read')
  listShifts(@GetTenantContext() ctx: TenantContext, @Query('activeOnly') activeOnly?: string) {
    return this.hrm.listShifts(ctx.tenantId, activeOnly === 'true');
  }

  @Post('hrm/shifts')
  @RequirePermissions('manufacture.hrm.manage')
  createShift(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateMfgShiftDto) {
    return this.hrm.createShift(ctx.tenantId, dto);
  }

  @Put('hrm/shifts/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateShift(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgShiftDto,
  ) {
    return this.hrm.updateShift(ctx.tenantId, id, dto);
  }

  @Delete('hrm/shifts/:id')
  @RequirePermissions('manufacture.hrm.manage')
  deleteShift(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrm.deleteShift(ctx.tenantId, id);
  }

  @Get('hrm/employees')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  listEmployees(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('activeOnly') activeOnly?: string,
    @Query('departmentId') departmentId?: string,
    @Query('employeeType') employeeType?: string,
    @Query('fieldOnly') fieldOnly?: string,
    @Query('legalEntityId') legalEntityId?: string,
    @Query('workPlacement') workPlacement?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('workforceScope') workforceScope?: 'branch' | 'company',
  ) {
    const scopedEntity = resolveHrmEmployeeListLegalEntityScope(user, legalEntityId);
    return this.hrm.listEmployees(ctx.tenantId, activeOnly !== 'false', {
      departmentId,
      employeeType,
      fieldOnly: fieldOnly === 'true',
      legalEntityId: scopedEntity,
      workPlacement,
      retailBranchId,
      workforceScope:
        workforceScope === 'branch' || workforceScope === 'company' ? workforceScope : undefined,
    });
  }

  @Get('hrm/employees/me')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.attendance.self')
  getMyEmployee(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.hrm.getMyEmployee(ctx.tenantId, user.id);
  }

  @Post('hrm/employees/me/documents')
  @RequireAnyPermissions(
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  addMyEmployeeDocument(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateMfgEmployeeDocumentDto,
  ) {
    return this.hrm.addMyDocument(ctx.tenantId, user.id, dto);
  }

  @Get('hrm/employees/me/documents/:docId')
  @RequireAnyPermissions(
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  getMyEmployeeDocument(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.hrm.getMyDocument(ctx.tenantId, user.id, docId);
  }

  @Get('hrm/employees/me/documents/:docId/file')
  @RequireAnyPermissions(
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  async getMyEmployeeDocumentFile(
    @Res() res: Response,
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    const { stream, mime, fileName } = await this.hrm.streamMyDocumentFile(
      ctx.tenantId,
      user.id,
      docId,
    );
    const safeName = fileName.replace(/"/g, '');
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    stream.pipe(res);
  }

  @Delete('hrm/employees/me/documents/:docId')
  @RequireAnyPermissions(
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.read',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  deleteMyEmployeeDocument(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.hrm.deleteMyDocument(ctx.tenantId, user.id, docId);
  }

  @Get('hrm/employee-movements')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage', 'manufacture.hrm.read')
  listEmployeeBranchMovements(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('movementType') movementType?: string,
  ) {
    return this.employeeMovements.listMovements(ctx.tenantId, {
      status,
      employeeId,
      movementType,
    });
  }

  @Post('hrm/employee-movements')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  createEmployeeBranchMovement(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgEmployeeBranchMovementDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.employeeMovements.createMovement(ctx.tenantId, user.id, dto as never);
  }

  @Post('hrm/employee-movements/:id/approve')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  approveEmployeeBranchMovement(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.employeeMovements.approveMovement(ctx.tenantId, id, user.id);
  }

  @Post('hrm/employee-movements/:id/reject')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  rejectEmployeeBranchMovement(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectMfgEmployeeBranchMovementDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.employeeMovements.rejectMovement(ctx.tenantId, id, dto.reason, user.id);
  }

  @Get('hrm/my-compensation')
  @RequireAnyPermissions(
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  getMyCompensation(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    return this.hrm.getMyCompensation(ctx.tenantId, user.id, from, to, retailBranchId);
  }

  @Get('hrm/my-payslips')
  @RequireAnyPermissions(
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  listMyPayslips(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.hrm.listMyPayslips(ctx.tenantId, user.id);
  }

  @Get('hrm/my-payslips/:lineId')
  @RequireAnyPermissions(
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  )
  getMyPayslip(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('lineId', ParseUUIDPipe) lineId: string,
  ) {
    return this.hrm.getMyPayslipLine(ctx.tenantId, user.id, lineId);
  }

  @Get('hrm/employees/:id')
  @RequirePermissions('manufacture.hrm.read')
  getEmployee(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrm.getEmployee(ctx.tenantId, id);
  }

  @Public()
  @Get('public/employee-id-card/:id')
  @ApiOperation({ summary: 'Public employee ID verification (QR scan)' })
  publicEmployeeIdCard(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('v') verifyToken?: string,
  ) {
    return this.hrm.getPublicEmployeeIdCardVerify(ctx.tenantId, id, verifyToken ?? '');
  }

  @Get('hrm/id-card/settings-preview')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Sample ID card HTML for HR settings preview' })
  getIdCardSettingsPreview(
    @GetTenantContext() ctx: TenantContext,
    @Query('primaryColor') primaryColor?: string,
    @Query('accentColor') accentColor?: string,
    @Query('orientation') orientation?: 'vertical' | 'horizontal',
    @Req() req?: Request,
  ) {
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    return this.hrm.buildIdCardSettingsPreview(ctx.tenantId, origin, {
      primaryColor,
      accentColor,
      orientation,
    });
  }

  @Get('hrm/employees/:id/id-card')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  getEmployeeIdCard(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Req() req?: Request,
  ) {
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    return this.hrm.buildEmployeeIdCard(ctx.tenantId, id, retailBranchId, origin);
  }

  @Get('hrm/employees/:id/id-card.pdf')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Employee ID card PDF (Puppeteer / template.js)' })
  async getEmployeeIdCardPdf(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('retailBranchId') retailBranchId: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    const { buffer, fileName } = await this.hrm.exportEmployeeIdCardPdf(
      ctx.tenantId,
      id,
      retailBranchId,
      origin,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
    });
    res.send(buffer);
  }

  @Get('hrm/employees/:id/letters/:type')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.manage', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Offer / appointment letter preview payload (HTML + merged data)' })
  getEmployeeLetter(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('type') type: string,
    @Query('retailBranchId') retailBranchId: string | undefined,
    @Req() req: Request,
  ) {
    const letterType = normalizeHrmLetterTypeParam(type);
    if (!letterType) throw new BadRequestException('Letter type must be offer or appointment');
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    return this.hrm.buildEmployeeLetter(ctx.tenantId, id, letterType, retailBranchId, origin);
  }

  @Patch('hrm/employees/:id/letters/:type')
  @RequireAnyPermissions('manufacture.hrm.manage')
  @ApiOperation({ summary: 'Save draft offer / appointment letter overrides' })
  patchEmployeeLetter(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('type') type: string,
    @Body() dto: PatchMfgEmployeeLetterDto,
  ) {
    const letterType = normalizeHrmLetterTypeParam(type);
    if (!letterType) throw new BadRequestException('Letter type must be offer or appointment');
    const overrides =
      dto.overrides && typeof dto.overrides === 'object' && !Array.isArray(dto.overrides)
        ? dto.overrides
        : {};
    return this.hrm.saveEmployeeLetterOverrides(ctx.tenantId, id, letterType, overrides);
  }

  @Get('hrm/employees/:id/letters/:type.pdf')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.manage', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Offer / appointment letter PDF (Puppeteer / letters.js)' })
  async getEmployeeLetterPdf(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('type') type: string,
    @Query('retailBranchId') retailBranchId: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const letterType = normalizeHrmLetterTypeParam(type);
    if (!letterType) throw new BadRequestException('Letter type must be offer or appointment');
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    const { buffer, fileName } = await this.hrm.exportEmployeeLetterPdf(
      ctx.tenantId,
      id,
      letterType,
      retailBranchId,
      origin,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
    });
    res.send(buffer);
  }

  @Get('hrm/employees/:id/id-card.jpg')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Employee ID card JPG side (300 DPI default)' })
  async getEmployeeIdCardJpg(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('side') side: string | undefined,
    @Query('dpi') dpiRaw: string | undefined,
    @Query('retailBranchId') retailBranchId: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const sideNorm: 'front' | 'back' = side === 'back' ? 'back' : 'front';
    const dpi = Math.min(600, Math.max(72, Number(dpiRaw) || 300));
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    const { buffer, fileName } = await this.hrm.exportEmployeeIdCardJpg(
      ctx.tenantId,
      id,
      sideNorm,
      dpi,
      retailBranchId,
      origin,
    );
    res.set({
      'Content-Type': 'image/jpeg',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
    });
    res.send(buffer);
  }

  @Post('hrm/id-cards/batch.pdf')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Batch employee ID cards — one PDF, front/back per employee' })
  async postBatchEmployeeIdCardPdf(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgIdCardBatchPdfDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const origin =
      String(req?.headers?.origin ?? '').trim() ||
      (() => {
        const ref = String(req?.headers?.referer ?? '').trim();
        try {
          return ref ? new URL(ref).origin : undefined;
        } catch {
          return undefined;
        }
      })();
    const { buffer, fileName } = await this.hrm.exportBatchEmployeeIdCardPdf(
      ctx.tenantId,
      dto.employeeIds,
      dto.retailBranchId,
      origin,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
    });
    res.send(buffer);
  }

  @Post('hrm/employees')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.branch.manage')
  createEmployee(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgEmployeeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.createEmployee(ctx.tenantId, dto, user.id);
  }

  @Put('hrm/employees/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateEmployee(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgEmployeeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.updateEmployee(ctx.tenantId, id, dto, user.id);
  }

  @Delete('hrm/employees/:id')
  @RequirePermissions('manufacture.hrm.manage')
  deleteEmployee(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrm.deleteEmployee(ctx.tenantId, id);
  }

  @Get('hrm/employees/:id/warehouses')
  @RequirePermissions('manufacture.hrm.read')
  getEmployeeWarehouses(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouse.getEmployeeWarehouses(ctx.tenantId, id);
  }

  @Put('hrm/employees/:id/warehouses')
  @RequirePermissions('manufacture.hrm.manage')
  setEmployeeWarehouses(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { assignments: Array<{ warehouseId: string; staffRole: string; isPrimary?: boolean }> },
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouse.setEmployeeWarehouses(ctx.tenantId, id, body.assignments ?? [], user.id);
  }

  @Post('hrm/employees/:id/invite')
  @RequirePermissions('manufacture.hrm.manage')
  inviteEmployeeUser(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteMfgEmployeeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmTeam.inviteEmployeeUser(ctx.tenantId, id, dto, user.id);
  }

  @Post('hrm/employees/:id/documents')
  @RequirePermissions('manufacture.hrm.manage')
  addEmployeeDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMfgEmployeeDocumentDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.addDocument(ctx.tenantId, id, dto, user.id);
  }

  @Delete('hrm/employees/:employeeId/documents/:docId')
  @RequirePermissions('manufacture.hrm.manage')
  deleteEmployeeDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.hrm.deleteDocument(ctx.tenantId, employeeId, docId);
  }

  @Post('hrm/employees/:id/experience')
  @RequirePermissions('manufacture.hrm.manage')
  addEmployeeExperience(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMfgEmployeeExperienceDto,
  ) {
    return this.hrm.addExperience(ctx.tenantId, id, dto);
  }

  @Delete('hrm/employees/:employeeId/experience/:expId')
  @RequirePermissions('manufacture.hrm.manage')
  deleteEmployeeExperience(
    @GetTenantContext() ctx: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('expId', ParseUUIDPipe) expId: string,
  ) {
    return this.hrm.deleteExperience(ctx.tenantId, employeeId, expId);
  }

  @Get('hrm/attendance')
  @RequirePermissions('manufacture.hrm.read')
  listAttendance(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.hrm.listAttendance(ctx.tenantId, from, to, employeeId);
  }

  @Post('hrm/attendance')
  @RequirePermissions('manufacture.hrm.manage')
  markAttendance(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MarkMfgAttendanceDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.markAttendance(ctx.tenantId, dto, user.id);
  }

  @Post('hrm/attendance/field-check-in')
  @RequirePermissions('manufacture.hrm.manage')
  fieldCheckIn(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: FieldMfgCheckInDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.fieldCheckIn(ctx.tenantId, dto.employeeId, dto, user.id);
  }

  @Post('hrm/attendance/face-check-in')
  @RequirePermissions('manufacture.hrm.manage')
  faceCheckIn(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: FaceMfgCheckInDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.faceCheckIn(ctx.tenantId, dto.employeeId, dto, user.id);
  }

  @Get('hrm/geo-config')
  @RequirePermissions('manufacture.hrm.read')
  hrmGeoConfig(@GetTenantContext() ctx: TenantContext) {
    return this.hrm.getHrmGeoConfig(ctx.tenantId);
  }

  @Get('hrm/field-routes')
  @RequirePermissions('manufacture.hrm.read')
  listFieldRoutes(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.hrm.listFieldRoutePings(ctx.tenantId, from, to, employeeId);
  }

  @Post('hrm/field-routes/ping')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.self')
  fieldRoutePing(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: FieldMfgRoutePingDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.recordFieldRoutePing(ctx.tenantId, dto, user.id);
  }

  @Get('hrm/attendance/punches')
  @RequireAnyPermissions(
    'manufacture.hrm.read',
    'manufacture.branch.manage',
    'manufacture.hrm.attendance.self',
  )
  async listAttendancePunches(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    const perms = user.permissions ?? [];
    const canViewTeam =
      perms.includes('*') ||
      perms.includes('manufacture.manage') ||
      perms.includes('manufacture.hrm.read') ||
      perms.includes('manufacture.branch.manage');
    if (canViewTeam) {
      return this.hrmAtt.listPunches(ctx.tenantId, from, to, employeeId);
    }
    const { employee } = await this.hrm.getMyEmployee(ctx.tenantId, user.id);
    if (!employee) {
      throw new ForbiddenException('Link your employee record in web HR before using attendance');
    }
    const ownId = String(employee.id);
    if (employeeId && employeeId !== ownId) {
      throw new ForbiddenException('You can only view your own attendance punches');
    }
    return this.hrmAtt.listPunches(ctx.tenantId, from, to, ownId);
  }

  @Get('hrm/attendance/face-log')
  @RequireAnyPermissions(
    'manufacture.hrm.read',
    'manufacture.branch.manage',
    'manufacture.hrm.attendance.self',
  )
  async listFaceAttendanceLog(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    const perms = user.permissions ?? [];
    const canViewTeam =
      perms.includes('*') ||
      perms.includes('manufacture.manage') ||
      perms.includes('manufacture.hrm.read') ||
      perms.includes('manufacture.branch.manage');
    if (canViewTeam) {
      return this.hrmAtt.listFaceAttendanceLog(ctx.tenantId, from, to, employeeId);
    }
    const { employee } = await this.hrm.getMyEmployee(ctx.tenantId, user.id);
    if (!employee) {
      throw new ForbiddenException('Link your employee record in web HR before using attendance');
    }
    const ownId = String(employee.id);
    if (employeeId && employeeId !== ownId) {
      throw new ForbiddenException('You can only view your own face attendance log');
    }
    return this.hrmAtt.listFaceAttendanceLog(ctx.tenantId, from, to, ownId);
  }

  @Post('hrm/attendance/punch')
  @RequireAnyPermissions(
    'manufacture.hrm.manage',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.manage',
  )
  recordAttendancePunch(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgAttendancePunchDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    const skipFaceVerify =
      dto.punchSource === 'ADMIN' && !dto.photoUrl ? true : undefined;
    return this.hrmAtt.recordPunch(
      ctx.tenantId,
      { ...dto, skipFaceVerify },
      user.id,
    );
  }

  @Post('hrm/attendance/hr-verify-request')
  @RequireAnyPermissions(
    'manufacture.hrm.manage',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.manage',
  )
  requestHrVerifyAttendance(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgAttendanceHrVerifyRequestDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.submitHrVerifyAttendanceRequest(ctx.tenantId, dto, user.id);
  }

  @Post('hrm/attendance/sync')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.self')
  syncOfflinePunches(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgOfflineSyncDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.syncOfflinePunches(ctx.tenantId, dto.punches, user.id);
  }

  @Post('hrm/devices/bind')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.self')
  bindDevice(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgBindDeviceDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.bindDevice(ctx.tenantId, dto, user.id);
  }

  @Delete('hrm/devices/:id')
  @RequirePermissions('manufacture.hrm.manage')
  revokeDevice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.revokeDevice(ctx.tenantId, id, user.id);
  }

  @Post('hrm/employees/:id/face/enroll')
  @RequireAnyPermissions(
    'manufacture.hrm.manage',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.manage',
  )
  enrollFace(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MfgFaceEnrollDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.enrollFace(ctx.tenantId, id, dto.photoUrl, {
      id: user.id,
      permissions: user.permissions,
      additionalPhotoUrls: dto.additionalPhotoUrls,
    });
  }

  @Get('hrm/employees/:id/face/enrollment')
  @RequireAnyPermissions(
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
    'manufacture.branch.manage',
  )
  getFaceEnrollment(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.getFaceEnrollment(ctx.tenantId, id, {
      id: user.id,
      permissions: user.permissions,
    });
  }

  @Get('hrm/face/enrollments/pending')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  listPendingFaceEnrollments(@GetTenantContext() ctx: TenantContext) {
    return this.hrmAtt.listPendingFaceEnrollments(ctx.tenantId);
  }

  @Patch('hrm/face/enrollments/:enrollmentId/review')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  reviewFaceEnrollment(
    @GetTenantContext() ctx: TenantContext,
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
    @Body() dto: { decision: 'APPROVED' | 'REJECTED' },
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.reviewFaceEnrollment(ctx.tenantId, enrollmentId, dto.decision, user.id);
  }

  @Get('hrm/attendance/corrections')
  @RequirePermissions('manufacture.hrm.read')
  listCorrections(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
  ) {
    return this.hrmAtt.listCorrections(ctx.tenantId, status);
  }

  @Post('hrm/attendance/corrections')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.self')
  requestCorrection(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgAttendanceCorrectionDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.requestCorrection(ctx.tenantId, dto, user.id);
  }

  @Patch('hrm/attendance/corrections/:id')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.approve')
  reviewCorrection(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MfgReviewCorrectionDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.reviewCorrection(ctx.tenantId, id, dto, user.id);
  }

  @Get('hrm/attendance/flags')
  @RequirePermissions('manufacture.hrm.read')
  listAttendanceFlags(
    @GetTenantContext() ctx: TenantContext,
    @Query('reviewed') reviewed?: string,
  ) {
    const r = reviewed === 'true' ? true : reviewed === 'false' ? false : undefined;
    return this.hrmAtt.listFlags(ctx.tenantId, r);
  }

  @Patch('hrm/attendance/flags/:id/review')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.approve')
  reviewAttendanceFlag(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.reviewFlag(ctx.tenantId, id, user.id);
  }

  @Patch('hrm/attendance/flags/:id/hr-verify')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.attendance.approve')
  reviewHrVerifyAttendanceFlag(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MfgHrVerifyAttendanceFlagDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.reviewHrVerifyAttendanceFlag(
      ctx.tenantId,
      id,
      dto.decision,
      user.id,
      dto.reviewNote,
    );
  }

  @Get('hrm/work-sites')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.manage', 'manufacture.manage')
  listWorkSites(
    @GetTenantContext() ctx: TenantContext,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.hrmAtt.listWorkSites(ctx.tenantId, activeOnly !== 'false');
  }

  @Get('hrm/work-sites/mine')
  @RequireAnyPermissions('manufacture.hrm.attendance.self', 'manufacture.hrm.read')
  listMyWorkSites(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.hrmAtt.listMyWorkSites(ctx.tenantId, user.id);
  }

  @Post('hrm/work-sites')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  createWorkSite(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgCreateWorkSiteDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.createWorkSite(ctx.tenantId, dto, user.id);
  }

  @Patch('hrm/work-sites/:id')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  updateWorkSite(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MfgUpdateWorkSiteDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.updateWorkSite(ctx.tenantId, id, dto, user.id);
  }

  @Delete('hrm/work-sites/:id')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  retireWorkSite(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.retireWorkSite(ctx.tenantId, id, user.id);
  }

  @Post('hrm/work-sites/:id/assign')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.manage')
  assignWorkSite(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MfgWorkSiteAssignDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.assignWorkSite(ctx.tenantId, id, dto, user.id);
  }

  @Get('hrm/rosters')
  @RequirePermissions('manufacture.hrm.read')
  listRosters(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.hrmAtt.listRosters(ctx.tenantId, from, to, employeeId);
  }

  @Post('hrm/rosters')
  @RequirePermissions('manufacture.hrm.manage')
  upsertRoster(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgRosterUpsertDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAtt.upsertRoster(ctx.tenantId, dto, user.id);
  }

  @Get('hrm/payroll/preview')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  payrollPreview(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('legalEntityId') legalEntityId?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('employeeId') employeeId?: string,
    @Query('workPlacement') workPlacement?: string,
    @Query('workforceScope') workforceScope?: 'branch' | 'company',
  ) {
    return this.hrm.payrollPreview(ctx.tenantId, from, to, {
      legalEntityId,
      retailBranchId,
      employeeId,
      workPlacement,
      workforceScope,
    });
  }

  @Post('hrm/payroll/runs')
  @RequirePermissions('manufacture.hrm.manage')
  createPayrollRun(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: MfgPayrollPeriodDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrm.createPayrollRun(ctx.tenantId, dto, user.id);
  }

  @Get('hrm/payroll/runs')
  @RequirePermissions('manufacture.hrm.read')
  listPayrollRuns(@GetTenantContext() ctx: TenantContext) {
    return this.hrm.listPayrollRuns(ctx.tenantId);
  }

  @Get('hrm/payroll/runs/:id')
  @RequirePermissions('manufacture.hrm.read')
  getPayrollRun(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrm.getPayrollRun(ctx.tenantId, id);
  }

  @Patch('hrm/payroll/runs/:id/status')
  @RequirePermissions('manufacture.hrm.manage')
  updatePayrollStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: 'APPROVED' | 'PAID',
  ) {
    return this.hrm.updatePayrollStatus(ctx.tenantId, id, status);
  }

  @Patch('hrm/payroll/runs/:runId/lines/:lineId')
  @RequirePermissions('manufacture.hrm.manage')
  updatePayrollLine(
    @GetTenantContext() ctx: TenantContext,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @Body() dto: UpdateMfgPayrollLineDto,
  ) {
    return this.hrm.updatePayrollLine(ctx.tenantId, runId, lineId, dto);
  }

  @Get('hrm/leave/policies')
  @RequirePermissions('manufacture.hrm.read')
  listLeavePolicies(@GetTenantContext() ctx: TenantContext) {
    return this.hrmAdvanced.listLeavePolicies(ctx.tenantId);
  }

  @Post('hrm/leave/policies')
  @RequirePermissions('manufacture.hrm.manage')
  createLeavePolicy(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: UpsertMfgLeavePolicyDto,
  ) {
    return this.hrmAdvanced.createLeavePolicy(ctx.tenantId, dto);
  }

  @Patch('hrm/leave/policies/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateLeavePolicy(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgLeavePolicyDto,
  ) {
    return this.hrmAdvanced.updateLeavePolicy(ctx.tenantId, id, dto);
  }

  @Put('hrm/leave/policies/role-rules')
  @RequirePermissions('manufacture.hrm.manage')
  setLeavePolicyRoleRule(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SetMfgLeavePolicyRoleRuleDto,
  ) {
    return this.hrmAdvanced.setLeavePolicyRoleRule(ctx.tenantId, dto.roleCode, dto.policyId);
  }

  @Get('hrm/leave/policies/preview')
  @RequirePermissions('manufacture.hrm.read')
  previewEmployeeLeavePolicy(
    @GetTenantContext() ctx: TenantContext,
    @Query('employeeId') employeeId: string,
  ) {
    return this.hrmAdvanced.previewEmployeeLeavePolicy(ctx.tenantId, employeeId);
  }

  @Get('hrm/leave/types')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.leave.self')
  listLeaveTypes(@GetTenantContext() ctx: TenantContext) {
    return this.hrmAdvanced.listLeaveTypes(ctx.tenantId);
  }

  @Post('hrm/leave/types')
  @RequirePermissions('manufacture.hrm.manage')
  createLeaveType(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateMfgLeaveTypeDto) {
    return this.hrmAdvanced.createLeaveType(ctx.tenantId, dto);
  }

  @Put('hrm/leave/types/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateLeaveType(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgLeaveTypeDto,
  ) {
    return this.hrmAdvanced.updateLeaveType(ctx.tenantId, id, dto);
  }

  @Delete('hrm/leave/types/:id')
  @RequirePermissions('manufacture.hrm.manage')
  deleteLeaveType(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.hrmAdvanced.deleteLeaveType(ctx.tenantId, id);
  }

  @Get('hrm/leave/balances')
  @RequirePermissions('manufacture.hrm.read')
  listLeaveBalances(
    @GetTenantContext() ctx: TenantContext,
    @Query('employeeId') employeeId?: string,
    @Query('year') year?: string,
  ) {
    return this.hrmAdvanced.listLeaveBalances(ctx.tenantId, employeeId, year ? Number(year) : undefined);
  }

  @Post('hrm/leave/balances/init')
  @RequirePermissions('manufacture.hrm.manage')
  initLeaveBalances(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: InitMfgLeaveBalancesDto,
  ) {
    return this.hrmAdvanced.initLeaveBalancesBatch(
      ctx.tenantId,
      dto.employeeId,
      dto.year,
      dto.syncFromPolicy !== false,
    );
  }

  @Patch('hrm/leave/balances/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateLeaveBalance(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgLeaveBalanceDto,
  ) {
    return this.hrmAdvanced.updateLeaveBalance(ctx.tenantId, id, dto.allotted);
  }

  @Get('hrm/leave/requests')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.branch.manage')
  listLeaveRequests(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    return this.hrmAdvanced.listLeaveRequests(ctx.tenantId, status, undefined, retailBranchId);
  }

  @Get('hrm/leave/me/balances')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.leave.self')
  async myLeaveBalances(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    const { employee } = await this.hrm.getMyEmployee(ctx.tenantId, user.id);
    return this.hrmAdvanced.listLeaveBalances(ctx.tenantId, employee.id);
  }

  @Get('hrm/leave/me/requests')
  @RequireAnyPermissions('manufacture.hrm.read', 'manufacture.hrm.leave.self')
  async myLeaveRequests(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    const { employee } = await this.hrm.getMyEmployee(ctx.tenantId, user.id);
    return this.hrmAdvanced.listLeaveRequests(ctx.tenantId, undefined, employee.id);
  }

  @Post('hrm/leave/me/requests')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.leave.self')
  async applyMyLeave(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: Omit<ApplyMfgLeaveDto, 'employeeId'>,
    @GetUser() user: AuthenticatedUser,
  ) {
    const { employee } = await this.hrm.getMyEmployee(ctx.tenantId, user.id);
    return this.hrmAdvanced.applyLeave(ctx.tenantId, { ...dto, employeeId: employee.id }, user.id);
  }

  @Post('hrm/leave/me/requests/:id/cancel')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.hrm.leave.self')
  async cancelMyLeave(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    const { employee } = await this.hrm.getMyEmployee(ctx.tenantId, user.id);
    return this.hrmAdvanced.cancelLeaveRequestByEmployee(ctx.tenantId, employee.id, id);
  }

  @Post('hrm/leave/requests')
  @RequirePermissions('manufacture.hrm.manage')
  applyLeave(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: ApplyMfgLeaveDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAdvanced.applyLeave(ctx.tenantId, dto, user.id);
  }

  @Patch('hrm/leave/requests/:id')
  @RequireAnyPermissions('manufacture.hrm.manage', 'manufacture.branch.manage')
  reviewLeaveRequest(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewMfgLeaveDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    const perms = user.permissions ?? [];
    const branchDeskOnly =
      perms.includes('manufacture.branch.manage') &&
      !perms.includes('manufacture.hrm.manage') &&
      !perms.includes('manufacture.manage') &&
      !perms.includes('*');
    if (branchDeskOnly && !dto.retailBranchId?.trim()) {
      throw new BadRequestException('retailBranchId is required for branch leave approval');
    }
    return this.hrmAdvanced.reviewLeaveRequest(ctx.tenantId, id, dto, user.id);
  }

  @Post('hrm/leave/requests/:id/revoke')
  @RequirePermissions('manufacture.hrm.manage')
  revokeLeaveRequest(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokeMfgLeaveDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAdvanced.revokeLeaveRequest(ctx.tenantId, id, dto.reason, user.id);
  }

  @Get('hrm/advances')
  @RequirePermissions('manufacture.hrm.read')
  listAdvances(@GetTenantContext() ctx: TenantContext, @Query('employeeId') employeeId?: string) {
    return this.hrmAdvanced.listAdvances(ctx.tenantId, employeeId);
  }

  @Post('hrm/advances')
  @RequirePermissions('manufacture.hrm.manage')
  createAdvance(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgAdvanceDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAdvanced.createAdvance(ctx.tenantId, dto, user.id);
  }

  @Get('hrm/deductions')
  @RequirePermissions('manufacture.hrm.read')
  listDeductions(
    @GetTenantContext() ctx: TenantContext,
    @Query('employeeId') employeeId?: string,
    @Query('pendingOnly') pendingOnly?: string,
  ) {
    return this.hrmAdvanced.listDeductions(ctx.tenantId, employeeId, pendingOnly === 'true');
  }

  @Post('hrm/deductions')
  @RequirePermissions('manufacture.hrm.manage')
  createDeduction(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgDeductionDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAdvanced.createDeduction(ctx.tenantId, dto, user.id);
  }

  @Get('hrm/exit')
  @RequirePermissions('manufacture.hrm.read')
  listExitClearances(@GetTenantContext() ctx: TenantContext, @Query('status') status?: string) {
    return this.hrmAdvanced.listExitClearances(ctx.tenantId, status);
  }

  @Post('hrm/exit')
  @RequirePermissions('manufacture.hrm.manage')
  initiateExit(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: InitiateMfgExitDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hrmAdvanced.initiateExit(ctx.tenantId, dto, user.id);
  }

  @Patch('hrm/exit/:id')
  @RequirePermissions('manufacture.hrm.manage')
  updateExitChecklist(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgExitChecklistDto,
  ) {
    return this.hrmAdvanced.updateExitChecklist(ctx.tenantId, id, dto);
  }

  @Post('hrm/documents/uploads')
  @RequireAnyPermissions(
    'manufacture.hrm.manage',
    'manufacture.branch.manage',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.read',
  )
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload employee document (PDF/image)' })
  uploadEmployeeDocument(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.saveEmployeeDocument(file, ctx.tenantId);
  }

  // ─── Expenses & Treasury ────────────────────────────────────────────────────

  @Get('expenses/categories')
  @RequireAnyPermissions('manufacture.expense.read', 'manufacture.expense.manage')
  listExpenseCategories(@GetTenantContext() ctx: TenantContext) {
    return this.treasury.listCategories(ctx.tenantId);
  }

  @Post('expenses/categories')
  @RequirePermissions('manufacture.expense.approve')
  createExpenseCategory(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgExpenseCategoryDto,
  ) {
    return this.treasury.createCategory(ctx.tenantId, dto.name);
  }

  @Post('expenses/receipts/uploads')
  @RequirePermissions('manufacture.expense.manage')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  uploadExpenseReceipt(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.uploads.saveExpenseReceipt(file, ctx.tenantId);
  }

  @Get('expenses')
  @RequireAnyPermissions('manufacture.expense.read', 'manufacture.expense.manage')
  listExpenses(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('legalEntityId') legalEntityId?: string,
    @Query('search') search?: string,
  ) {
    return this.treasury.listExpenses(
      ctx.tenantId,
      { from, to, category, status, employeeId, retailBranchId, legalEntityId, search },
      { userId: user.id, permissions: user.permissions },
    );
  }

  @Post('expenses')
  @RequirePermissions('manufacture.expense.manage')
  createExpense(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgExpenseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.createExpense(ctx.tenantId, dto, user.id, user.permissions);
  }

  @Put('expenses/:id')
  @RequirePermissions('manufacture.expense.manage')
  updateExpense(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgExpenseDto,
  ) {
    return this.treasury.updateExpense(ctx.tenantId, id, dto);
  }

  @Post('expenses/:id/approve')
  @RequireAnyPermissions(
    'manufacture.expense.approve',
    'manufacture.branch.manage',
    'manufacture.manage',
  )
  approveExpense(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.approveExpense(ctx.tenantId, id, user.id, user.permissions ?? []);
  }

  @Post('expenses/:id/reject')
  @RequireAnyPermissions(
    'manufacture.expense.approve',
    'manufacture.branch.manage',
    'manufacture.manage',
  )
  rejectExpense(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectMfgTreasuryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.rejectExpense(ctx.tenantId, id, dto.reason, user.id, user.permissions ?? []);
  }

  @Get('income')
  @RequirePermissions('manufacture.expense.read')
  listIncome(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: string,
  ) {
    return this.treasury.listIncomes(ctx.tenantId, { from, to, status });
  }

  @Post('income')
  @RequirePermissions('manufacture.expense.approve')
  createIncome(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgIncomeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.createIncome(ctx.tenantId, dto, user.id, user.permissions);
  }

  @Post('income/:id/approve')
  @RequirePermissions('manufacture.expense.approve')
  approveIncome(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.approveIncome(ctx.tenantId, id, user.id);
  }

  @Post('income/:id/reject')
  @RequirePermissions('manufacture.expense.approve')
  rejectIncome(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectMfgTreasuryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.rejectIncome(ctx.tenantId, id, dto.reason, user.id);
  }

  @Get('treasury/bank-accounts')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.manage', 'manufacture.branch.manage')
  listTreasuryBankAccounts(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.treasuryBanks.list(ctx.tenantId, { legalEntityId: scoped });
  }

  @Get('treasury/bank-accounts/for-branch/:retailBranchId')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.manage',
    'manufacture.branch.manage',
    'manufacture.branch.sales',
  )
  listTreasuryBankAccountsForBranch(
    @GetTenantContext() ctx: TenantContext,
    @Param('retailBranchId', ParseUUIDPipe) retailBranchId: string,
  ) {
    return this.treasuryBanks.listForBranch(ctx.tenantId, retailBranchId);
  }

  @Post('treasury/bank-accounts')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.manage')
  createTreasuryBankAccount(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateMfgTreasuryBankAccountDto,
  ) {
    const scoped = resolveLegalEntityScope(user, dto.legalEntityId);
    return this.treasuryBanks.create(ctx.tenantId, {
      ...dto,
      legalEntityId: scoped ?? dto.legalEntityId,
    });
  }

  @Patch('treasury/bank-accounts/:id')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.manage')
  updateTreasuryBankAccount(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgTreasuryBankAccountDto,
  ) {
    return this.treasuryBanks.update(ctx.tenantId, id, dto);
  }

  @Get('treasury/bank-accounts/:id/ledger')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.manage', 'manufacture.branch.manage')
  treasuryBankLedger(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    return this.treasuryBanks.ledger(ctx.tenantId, id, from, to, retailBranchId);
  }

  @Get('treasury/cash-position')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.ledger', 'manufacture.manage')
  treasuryCashPosition(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId: string,
  ) {
    return this.treasury.cashPosition(ctx.tenantId, retailBranchId);
  }

  @Post('treasury/legacy-cash-ledger/preview')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.ledger')
  previewLegacyCashLedgerSync(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: LegacyCashLedgerSyncDto,
  ) {
    return this.treasury.previewLegacyCashLedgerSync(ctx.tenantId, {
      retailBranchId: dto.retailBranchId,
      from: dto.from,
      to: dto.to,
    });
  }

  @Post('treasury/legacy-cash-ledger/apply')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.ledger')
  applyLegacyCashLedgerSync(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: LegacyCashLedgerSyncDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.applyLegacyCashLedgerSync(ctx.tenantId, user.id, {
      retailBranchId: dto.retailBranchId,
      from: dto.from,
      to: dto.to,
      confirm: dto.confirm,
    });
  }

  @Get('treasury/day-book')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.branch.manage',
    'manufacture.expense.manage',
    'manufacture.reports',
    'manufacture.manage',
  )
  dayBook(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.treasury.dayBook(ctx.tenantId, from, to, retailBranchId, scoped);
  }

  @Get('treasury/business-sales-report')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.branch.manage',
    'manufacture.reports',
    'manufacture.manage',
  )
  businessSalesReport(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.treasury.businessSalesReport(ctx.tenantId, retailBranchId, scoped);
  }

  @Get('treasury/cash-ledger')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.branch.manage',
    'manufacture.expense.manage',
    'manufacture.reports',
    'manufacture.manage',
  )
  cashLedger(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('account') account = 'CASH',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('bankAccountId') bankAccountId?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.treasury.cashLedger(
      ctx.tenantId,
      account,
      from,
      to,
      retailBranchId,
      bankAccountId,
      scoped,
    );
  }

  @Get('treasury/branch-digital-ledger')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.branch.manage',
    'manufacture.expense.manage',
    'manufacture.reports',
    'manufacture.manage',
  )
  branchDigitalLedger(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('bankAccountId') bankAccountId?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.treasury.branchDigitalLedger(
      ctx.tenantId,
      from,
      to,
      retailBranchId,
      bankAccountId,
      legalEntityId,
    );
  }

  @Get('treasury/cash-transfers')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.branch.manage',
    'manufacture.expense.manage',
    'manufacture.manage',
  )
  listCashTransfers(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('status') status?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.treasury.listCashTransfers(ctx.tenantId, retailBranchId, status, scoped);
  }

  @Post('treasury/cash-transfers')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.expense.manage', 'manufacture.manage')
  createCashTransfer(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateMfgCashTransferDto,
  ) {
    return this.treasury.createCashTransfer(ctx.tenantId, user.id, dto, user.permissions ?? []);
  }

  @Post('treasury/cash-transfers/:id/approve')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.manage')
  approveCashTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveMfgCashTransferDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.approveCashTransfer(ctx.tenantId, id, user.id, user.permissions ?? [], dto);
  }

  @Post('treasury/cash-transfers/:id/reject')
  @RequireAnyPermissions('manufacture.ledger', 'manufacture.manage')
  rejectCashTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectMfgTreasuryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.rejectCashTransfer(ctx.tenantId, id, dto.reason, user.id);
  }

  @Post('treasury/vouchers')
  @RequireAnyPermissions(
    'manufacture.ledger',
    'manufacture.manage',
    'manufacture.branch.manage',
  )
  createTreasuryVoucher(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateMfgTreasuryVoucherDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.treasury.createManualVoucher(ctx.tenantId, user.id, dto, user.permissions ?? []);
  }

  @Get('treasury/profit-loss')
  @RequirePermissions('manufacture.reports')
  profitAndLoss(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.treasury.profitAndLoss(ctx.tenantId, from, to, scoped);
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
