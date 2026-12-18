import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { WorkspaceLeaseStatus } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { TenantTeamService } from '../auth/tenant-team.service';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { WorkspaceService } from './workspace.service';
import { WorkspacePlatformService } from './workspace-platform.service';
import { WorkspaceBillingService } from './workspace-billing.service';
import { WorkspaceAccountingService } from './workspace-accounting.service';
import { WorkspaceLeaseService } from './workspace-lease.service';
import { WorkspaceUploadService } from './workspace-upload.service';
import { WorkspaceVacantFeedService } from './workspace-vacant-feed.service';
import { WorkspaceTeamService } from './workspace-team.service';
import { WorkspaceLandlordService } from './workspace-landlord.service';
import {
  AddPowerReadingDto,
  CreateManualInvoiceDto,
  CreateWorkspaceLeaseDto,
  CreateWorkspaceLesseeDto,
  DraftWorkspaceLeaseDto,
  GenerateMonthlyInvoicesDto,
  GeneratePowerInvoicesDto,
  InviteWorkspaceAccountantDto,
  InviteWorkspaceStaffDto,
  UpdateWorkspaceInvoiceDto,
  RegenerateWorkspaceInvoiceDto,
  RecordWorkspacePaymentDto,
  SendWorkspaceInvoiceEmailDto,
  SendWorkspaceInvoiceWhatsAppDto,
  SendWorkspaceTestEmailDto,
  UpdateWorkspaceBuildingDto,
  UpdateWorkspaceLeaseDto,
  UpdateWorkspaceLesseeDto,
  UpdateWorkspaceSettingsDto,
  UpdateWorkspaceUnitDto,
  UploadLeaseDocumentDto,
  WorkspaceBuildingDto,
  WorkspaceExpenseDto,
  UpdateWorkspaceExpenseDto,
  UpdateWorkspaceTeamUserDto,
  WorkspaceLandlordDto,
  UpdateWorkspaceLandlordDto,
  WorkspaceLoginDto,
  WorkspaceUnitDto,
} from './dto/workspace.dto';

@ApiTags('Workspace')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('workspace')
export class WorkspaceController {
  constructor(
    private readonly workspace: WorkspaceService,
    private readonly leases: WorkspaceLeaseService,
    private readonly billing: WorkspaceBillingService,
    private readonly accounting: WorkspaceAccountingService,
    private readonly uploads: WorkspaceUploadService,
    private readonly auth: AuthService,
    private readonly platform: WorkspacePlatformService,
    private readonly team: TenantTeamService,
    private readonly workspaceTeam: WorkspaceTeamService,
    private readonly landlords: WorkspaceLandlordService,
    private readonly vacantFeeds: WorkspaceVacantFeedService,
  ) {}

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Workspace admin login (mobile + MPIN)' })
  async login(@Body() dto: WorkspaceLoginDto, @Req() req: Request) {
    const result = await this.auth.loginWithMobile(dto, req.ip, req.headers['user-agent'], {
      industryCode: 'WORKSPACE_RENT',
    });
    if (result.user?.tenantId) {
      await this.platform.assertWorkspaceAccess(result.user.tenantId);
    }
    return {
      token: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      accessToken: result.tokens.accessToken,
      user: result.user,
    };
  }

  @Public()
  @Get('public/config')
  @ApiOperation({ summary: 'Public property config + vacant units' })
  @ApiQuery({ name: 'slug', required: false })
  async publicConfig(@Query('slug') slug?: string, @Req() req?: Request) {
    const headerSlug = req?.headers['x-workspace-slug'] as string | undefined;
    const host = req?.headers['x-workspace-domain'] as string | undefined
      || req?.headers.host;
    const tenantId = await this.workspace.resolveTenantId(slug || headerSlug, host);
    return this.workspace.getPublicConfig(tenantId);
  }

  @Public()
  @Get('public/feeds/google-vacant.xml')
  @ApiOperation({ summary: 'Google Ads / Merchant feed — vacant workspace units' })
  @ApiQuery({ name: 'slug', required: true })
  async googleVacantFeed(@Query('slug') slug: string, @Res() res: Response) {
    const xml = await this.vacantFeeds.buildGoogleXmlBySlug(slug);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  }

  @Public()
  @Get('public/feeds/meta-vacant.csv')
  @ApiOperation({ summary: 'Meta catalog CSV — vacant workspace units' })
  @ApiQuery({ name: 'slug', required: true })
  async metaVacantFeed(@Query('slug') slug: string, @Res() res: Response) {
    const csv = await this.vacantFeeds.buildMetaCsvBySlug(slug);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.send(csv);
  }

  @Get('dashboard')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'Dashboard — occupancy, units, estimated rent' })
  dashboard(@GetTenantContext() ctx: TenantContext) {
    return this.workspace.dashboard(ctx.tenantId);
  }

  @Get('settings')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'Get workspace property settings' })
  getSettings(@GetTenantContext() ctx: TenantContext) {
    return this.workspace.getSettings(ctx.tenantId);
  }

  @Put('settings')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Update property settings & GST details' })
  updateSettings(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: UpdateWorkspaceSettingsDto,
  ) {
    return this.workspace.updateSettings(ctx.tenantId, dto);
  }

  @Post('settings/uploads')
  @RequirePermissions('workspace.manage')
  @UseInterceptors(
    FilesInterceptor('files', 12, { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiOperation({ summary: 'Upload logo, favicon, or gallery images (JPEG/PNG/WebP/GIF/ICO)' })
  @ApiConsumes('multipart/form-data')
  uploadBranding(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.uploads.saveBrandingImages(files, ctx.tenantId);
  }

  @Post('settings/invoice-signs/uploads')
  @RequirePermissions('workspace.manage')
  @UseInterceptors(
    FilesInterceptor('files', 2, { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiOperation({ summary: 'Upload invoice signature or stamp image' })
  @ApiConsumes('multipart/form-data')
  uploadInvoiceSignImages(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.uploads.saveInvoiceSignImages(files, ctx.tenantId);
  }

  @Get('whatsapp/templates')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'WhatsApp template status' })
  whatsappTemplates(@GetTenantContext() ctx: TenantContext) {
    return this.workspace.getWhatsAppTemplates(ctx.tenantId);
  }

  @Post('whatsapp/ensure-templates')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Sync required Meta WhatsApp templates' })
  ensureWhatsAppTemplates(@GetTenantContext() ctx: TenantContext) {
    return this.workspace.ensureWhatsAppTemplates(ctx.tenantId);
  }

  @Get('buildings')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'List buildings' })
  listBuildings(@GetTenantContext() ctx: TenantContext) {
    return this.workspace.listBuildings(ctx.tenantId);
  }

  @Post('buildings')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Create building' })
  createBuilding(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: WorkspaceBuildingDto,
  ) {
    return this.workspace.createBuilding(ctx.tenantId, dto);
  }

  @Put('buildings/:id')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Update building' })
  updateBuilding(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceBuildingDto,
  ) {
    return this.workspace.updateBuilding(ctx.tenantId, id, dto);
  }

  @Delete('buildings/:id')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Soft-delete building (must have no units)' })
  deleteBuilding(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspace.deleteBuilding(ctx.tenantId, id);
  }

  @Get('units')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'List office units / spaces' })
  @ApiQuery({ name: 'buildingId', required: false })
  listUnits(
    @GetTenantContext() ctx: TenantContext,
    @Query('buildingId') buildingId?: string,
  ) {
    return this.workspace.listUnits(ctx.tenantId, buildingId);
  }

  @Post('units/uploads')
  @RequirePermissions('workspace.manage')
  @UseInterceptors(
    FilesInterceptor('files', 8, { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiOperation({ summary: 'Upload office unit photos (JPEG/PNG/WebP)' })
  @ApiConsumes('multipart/form-data')
  uploadUnitPhotos(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.uploads.saveUnitImages(files, ctx.tenantId);
  }

  @Post('units')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Create unit with SFT rent & tariff' })
  createUnit(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: WorkspaceUnitDto,
  ) {
    return this.workspace.createUnit(ctx.tenantId, dto);
  }

  @Put('units/:id')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Update unit' })
  updateUnit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceUnitDto,
  ) {
    return this.workspace.updateUnit(ctx.tenantId, id, dto);
  }

  @Delete('units/:id')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Soft-delete unit' })
  deleteUnit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspace.deleteUnit(ctx.tenantId, id);
  }

  // ── Lessees ────────────────────────────────────────────

  @Get('lessees')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'List lessees / tenants (B2B & B2C)' })
  @ApiQuery({ name: 'q', required: false })
  listLessees(@GetTenantContext() ctx: TenantContext, @Query('q') q?: string) {
    return this.leases.listLessees(ctx.tenantId, q);
  }

  @Get('lessees/directory')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'Floor-wise tenant directory (active leases)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'floor', required: false })
  @ApiQuery({ name: 'buildingId', required: false })
  listTenantDirectory(
    @GetTenantContext() ctx: TenantContext,
    @Query('q') q?: string,
    @Query('floor') floor?: string,
    @Query('buildingId') buildingId?: string,
  ) {
    const floorNum = floor != null && floor !== '' ? Number(floor) : undefined;
    return this.leases.listTenantDirectory(ctx.tenantId, {
      q,
      floor: Number.isFinite(floorNum) ? floorNum : undefined,
      buildingId,
    });
  }

  @Get('lessees/:id')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'Get lessee with lease history' })
  getLessee(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.getLessee(ctx.tenantId, id);
  }

  @Post('lessees')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Create lessee with GST details' })
  createLessee(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateWorkspaceLesseeDto,
  ) {
    return this.leases.createLessee(ctx.tenantId, dto);
  }

  @Put('lessees/:id')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Update lessee' })
  updateLessee(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceLesseeDto,
  ) {
    return this.leases.updateLessee(ctx.tenantId, id, dto);
  }

  @Delete('lessees/:id')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Soft-delete lessee' })
  deleteLessee(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.deleteLessee(ctx.tenantId, id);
  }

  // ── Leases ─────────────────────────────────────────────

  @Get('leases')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'List leases' })
  @ApiQuery({ name: 'status', required: false, enum: WorkspaceLeaseStatus })
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  listLeases(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: WorkspaceLeaseStatus,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.leases.listLeases(
      ctx.tenantId,
      status,
      includeArchived === 'true' || includeArchived === '1',
    );
  }

  @Get('leases/terms-preview')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Preview lease T&C HTML without saving' })
  @ApiQuery({ name: 'lesseeId', required: true })
  @ApiQuery({ name: 'unitId', required: true })
  @ApiQuery({ name: 'startDate', required: false })
  previewTerms(
    @GetTenantContext() ctx: TenantContext,
    @Query('lesseeId') lesseeId: string,
    @Query('unitId') unitId: string,
    @Query('startDate') startDate?: string,
  ) {
    return this.leases.getLeaseTermsPreview(ctx.tenantId, lesseeId, unitId, startDate);
  }

  @Get('leases/:id')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'Get lease with documents' })
  getLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.getLease(ctx.tenantId, id);
  }

  @Post('leases/draft')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Create draft lease with auto-generated T&C' })
  draftLease(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: DraftWorkspaceLeaseDto,
  ) {
    return this.leases.draftLease(ctx.tenantId, dto);
  }

  @Post('leases')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Create lease (optional immediate activation)' })
  createLease(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateWorkspaceLeaseDto,
  ) {
    return this.leases.createLease(ctx.tenantId, dto);
  }

  @Put('leases/:id')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Update lease terms & tariff snapshot' })
  updateLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceLeaseDto,
  ) {
    return this.leases.updateLease(ctx.tenantId, id, dto);
  }

  @Post('leases/:id/regenerate-terms')
  @RequirePermissions('workspace.leases')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Regenerate agreement HTML from property template + lease data' })
  regenerateLeaseTerms(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.regenerateLeaseTerms(ctx.tenantId, id);
  }

  @Post('leases/:id/activate')
  @RequirePermissions('workspace.leases')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate draft lease — marks unit occupied' })
  activateLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.activateLease(ctx.tenantId, id);
  }

  @Post('leases/:id/terminate')
  @RequirePermissions('workspace.leases')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'End lease & vacate office' })
  terminateLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.terminateLease(ctx.tenantId, id);
  }

  @Post('leases/:id/suspend')
  @RequirePermissions('workspace.leases')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend active lease (billing pause, office stays occupied)' })
  suspendLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.suspendLease(ctx.tenantId, id);
  }

  @Post('leases/:id/reactivate')
  @RequirePermissions('workspace.leases')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate suspended lease' })
  reactivateLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.reactivateLease(ctx.tenantId, id);
  }

  @Post('leases/:id/archive')
  @RequirePermissions('workspace.leases')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hide ended lease from list (soft archive)' })
  archiveLease(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leases.archiveLease(ctx.tenantId, id);
  }

  @Post('leases/:id/documents')
  @RequirePermissions('workspace.leases')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        docType: { type: 'string', enum: ['AGREEMENT', 'AMENDMENT', 'KYC', 'OTHER'] },
        notes: { type: 'string' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload signed agreement or KYC document' })
  async uploadLeaseDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadLeaseDocumentDto,
    @Req() req: Request,
  ) {
    const proto =
      (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() ||
      req.protocol;
    const host = req.get('host') || 'localhost:3000';
    const base =
      process.env.PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      `${proto}://${host}`;

    const saved = await this.uploads.saveLeaseDocument(file, ctx.tenantId, base);
    return this.leases.addLeaseDocument(ctx.tenantId, id, {
      docType: dto.docType ?? 'AGREEMENT',
      fileName: saved.fileName,
      fileUrl: saved.url,
      mimeType: saved.mimeType,
      fileSize: saved.fileSize,
      notes: dto.notes,
    });
  }

  @Delete('leases/:leaseId/documents/:docId')
  @RequirePermissions('workspace.leases')
  @ApiOperation({ summary: 'Delete lease document record' })
  deleteLeaseDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('leaseId', ParseUUIDPipe) leaseId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.leases.deleteLeaseDocument(ctx.tenantId, leaseId, docId);
  }

  // ── Billing ────────────────────────────────────────────

  @Get('billing/invoices')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'List rent invoices' })
  @ApiQuery({ name: 'billingMonth', required: false })
  @ApiQuery({ name: 'status', required: false })
  listInvoices(
    @GetTenantContext() ctx: TenantContext,
    @Query('billingMonth') billingMonth?: string,
    @Query('status') status?: string,
  ) {
    return this.billing.listInvoices(ctx.tenantId, {
      billingMonth,
      status: status as never,
    });
  }

  @Get('billing/alerts')
  @RequirePermissions('workspace.read')
  @ApiOperation({ summary: 'Overdue & due-soon invoice alerts' })
  billingAlerts(@GetTenantContext() ctx: TenantContext) {
    return this.billing.getPendingAlerts(ctx.tenantId);
  }

  @Get('billing/invoices/:id')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Get invoice with lines & payments' })
  getInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.billing.getInvoice(ctx.tenantId, id);
  }

  @Put('billing/invoices/:id')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Update invoice due date, notes, lessee contact on bill' })
  updateInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceInvoiceDto,
  ) {
    return this.billing.updateInvoice(ctx.tenantId, id, dto);
  }

  @Post('billing/invoices/:id/regenerate')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Recalculate invoice lines from lease (no payments recorded)' })
  regenerateInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegenerateWorkspaceInvoiceDto,
  ) {
    return this.billing.regenerateInvoice(ctx.tenantId, id, dto);
  }

  @Post('billing/invoices/:id/cancel')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Cancel (void) invoice — no payments recorded' })
  cancelInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.billing.voidInvoice(ctx.tenantId, id, body?.reason);
  }

  @Get('billing/invoices/:id/print')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Print HTML — B2B or B2C tax invoice' })
  @ApiQuery({ name: 'format', required: false, enum: ['B2B', 'B2C'] })
  printInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('format') format?: 'B2B' | 'B2C',
  ) {
    return this.billing.getInvoicePrintHtml(ctx.tenantId, id, format ?? 'B2B');
  }

  @Public()
  @Get('public/invoice-print/:id')
  @ApiOperation({ summary: 'Public signed invoice print HTML (for WhatsApp PDF link)' })
  @ApiQuery({ name: 'exp', required: true })
  @ApiQuery({ name: 'sig', required: true })
  @ApiQuery({ name: 'format', required: false, enum: ['B2B', 'B2C'] })
  async publicInvoicePrint(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
    @Query('format') format?: 'B2B' | 'B2C',
  ) {
    const html = await this.billing.getPublicInvoicePrintHtml(
      id,
      Number(exp),
      sig,
      format ?? 'B2B',
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  }

  @Post('billing/generate-monthly')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Generate rent invoices (alias)' })
  generateMonthly(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.billing.generateRentInvoices(ctx.tenantId, dto);
  }

  @Post('billing/generate-rent')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Generate rent invoices only' })
  generateRent(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.billing.generateRentInvoices(ctx.tenantId, dto);
  }

  @Post('billing/generate-maintenance')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Generate CAM / maintenance invoices only' })
  generateMaintenance(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.billing.generateMaintenanceInvoices(ctx.tenantId, dto);
  }

  @Post('billing/generate-rent-cam')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Generate rent + CAM on one invoice per lease' })
  generateRentCam(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.billing.generateRentCamInvoices(ctx.tenantId, dto);
  }

  @Post('billing/generate-power')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Generate electricity bills separately (POWER invoices)' })
  generatePower(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GeneratePowerInvoicesDto,
  ) {
    return this.billing.generatePowerInvoices(ctx.tenantId, dto);
  }

  @Post('billing/invoices/manual')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Add pending dues / opening balance invoice (custom amount)' })
  createManualInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateManualInvoiceDto,
  ) {
    return this.billing.createManualInvoice(ctx.tenantId, dto);
  }

  @Post('billing/leases/:leaseId/invoices')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Generate invoice for one lease & month' })
  @ApiQuery({ name: 'billingMonth', required: true })
  @ApiQuery({ name: 'powerUnits', required: false })
  generateOne(
    @GetTenantContext() ctx: TenantContext,
    @Param('leaseId', ParseUUIDPipe) leaseId: string,
    @Query('billingMonth') billingMonth: string,
    @Query('powerUnits') powerUnits?: string,
  ) {
    return this.billing.generateInvoiceForLease(
      ctx.tenantId,
      leaseId,
      billingMonth,
      powerUnits != null ? Number(powerUnits) : undefined,
    );
  }

  @Post('billing/invoices/:id/power-reading')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Add or update electricity meter reading on an invoice' })
  addPowerReading(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddPowerReadingDto,
  ) {
    return this.billing.addPowerReadingToInvoice(ctx.tenantId, id, dto);
  }

  @Post('billing/invoices/:id/payments')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Record payment against invoice' })
  recordPayment(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordWorkspacePaymentDto,
  ) {
    return this.billing.recordPayment(ctx.tenantId, id, dto);
  }

  @Post('billing/invoices/:id/send-whatsapp')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Send rent invoice via WhatsApp' })
  sendInvoiceWhatsApp(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendWorkspaceInvoiceWhatsAppDto,
  ) {
    return this.billing.sendInvoiceWhatsApp(ctx.tenantId, id, dto);
  }

  @Post('billing/invoices/:id/send-email')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Send rent invoice via email (GoDaddy SMTP)' })
  sendInvoiceEmail(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendWorkspaceInvoiceEmailDto,
  ) {
    return this.billing.sendInvoiceEmail(ctx.tenantId, id, dto);
  }

  @Post('billing/test-email')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Send test email to verify GoDaddy SMTP' })
  sendTestEmail(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SendWorkspaceTestEmailDto,
  ) {
    return this.billing.sendTestEmail(ctx.tenantId, dto.to);
  }

  @Post('billing/send-reminders')
  @RequirePermissions('workspace.billing')
  @ApiOperation({ summary: 'Send due/overdue reminders (email + WhatsApp)' })
  @ApiQuery({ name: 'overdueOnly', required: false })
  sendDueReminders(
    @GetTenantContext() ctx: TenantContext,
    @Query('overdueOnly') overdueOnly?: string,
  ) {
    return this.billing.sendDueReminders(ctx.tenantId, {
      overdueOnly: overdueOnly === 'true',
    });
  }

  @Get('accounting/gstr1')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'GSTR-1 summary for workspace rent invoices' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  gstr1Summary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('gstin') gstin?: string,
  ) {
    return this.accounting.gstr1Summary(ctx.tenantId, from, to, gstin);
  }

  @Get('accounting/gstr1.csv')
  @RequirePermissions('accounting.gstr1.export')
  @ApiOperation({ summary: 'Download GSTR-1 CSV' })
  async gstr1Csv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('gstin') gstin: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.accounting.gstr1Csv(ctx.tenantId, from, to, gstin);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('accounting/financial-report')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'P&L, collections, dues, GST flow, floor/building breakdown' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  financialReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.financialReport(ctx.tenantId, from, to);
  }

  @Get('accounting/financial-report.csv')
  @RequirePermissions('accounting.gstr1.export')
  @ApiOperation({ summary: 'Download financial report CSV' })
  async financialReportCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.accounting.financialReportCsv(ctx.tenantId, from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('accounting/financial-report.print')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'Financial report HTML for print/PDF' })
  async financialReportPrint(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const html = await this.accounting.financialReportPrintHtml(ctx.tenantId, from, to);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  }

  @Get('accounting/expenses')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'List operating expenses' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  listExpenses(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.listExpenses(ctx.tenantId, from, to);
  }

  @Post('accounting/expenses')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'Record salary, maintenance, landlord rent, etc.' })
  createExpense(@GetTenantContext() ctx: TenantContext, @Body() dto: WorkspaceExpenseDto) {
    return this.accounting.createExpense(ctx.tenantId, dto);
  }

  @Put('accounting/expenses/:id')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'Update expense' })
  updateExpense(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceExpenseDto,
  ) {
    return this.accounting.updateExpense(ctx.tenantId, id, dto);
  }

  @Delete('accounting/expenses/:id')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'Delete expense' })
  deleteExpense(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accounting.deleteExpense(ctx.tenantId, id);
  }

  @Get('team/accountants')
  @RequirePermissions('accounting.ca.manage')
  @ApiOperation({ summary: 'List CA / accountant users' })
  listAccountants(@GetTenantContext() ctx: TenantContext) {
    return this.team.listAccountants(ctx.tenantId);
  }

  @Post('team/accountants')
  @RequirePermissions('accounting.ca.manage')
  @ApiOperation({ summary: 'Invite CA login (ACCOUNTANT role)' })
  inviteAccountant(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: InviteWorkspaceAccountantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.team.inviteAccountant(ctx.tenantId, dto, user.id);
  }

  @Get('team/roles')
  @RequirePermissions('identity.user.read')
  @ApiOperation({ summary: 'List assignable workspace roles' })
  listTeamRoles(@GetTenantContext() ctx: TenantContext) {
    return this.workspaceTeam.listRoles(ctx.tenantId);
  }

  @Get('team/users')
  @RequirePermissions('identity.user.read')
  @ApiOperation({ summary: 'List admin / staff logins' })
  listTeamUsers(@GetTenantContext() ctx: TenantContext) {
    return this.workspaceTeam.listTeam(ctx.tenantId);
  }

  @Post('team/invite')
  @RequirePermissions('identity.user.create')
  @ApiOperation({ summary: 'Create or link admin / manager login' })
  inviteTeamUser(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: InviteWorkspaceStaffDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.workspaceTeam.inviteStaff(ctx.tenantId, dto, user.id);
  }

  @Put('team/users/:id')
  @RequirePermissions('identity.user.create')
  @ApiOperation({ summary: 'Update team user / CA' })
  updateTeamUser(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceTeamUserDto,
  ) {
    return this.workspaceTeam.updateUser(ctx.tenantId, id, dto);
  }

  @Delete('team/users/:id')
  @RequirePermissions('identity.user.create')
  @ApiOperation({ summary: 'Remove team user access' })
  removeTeamUser(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspaceTeam.deactivateUser(ctx.tenantId, id);
  }

  @Get('landlords')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'List landlord companies & rent payments' })
  listLandlords(@GetTenantContext() ctx: TenantContext) {
    return this.landlords.list(ctx.tenantId);
  }

  @Post('landlords')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Add landlord company' })
  createLandlord(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: WorkspaceLandlordDto,
  ) {
    return this.landlords.create(ctx.tenantId, dto);
  }

  @Put('landlords/:id')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Update landlord' })
  updateLandlord(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceLandlordDto,
  ) {
    return this.landlords.update(ctx.tenantId, id, dto);
  }

  @Delete('landlords/:id')
  @RequirePermissions('workspace.manage')
  @ApiOperation({ summary: 'Delete landlord' })
  removeLandlord(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.landlords.remove(ctx.tenantId, id);
  }
}
