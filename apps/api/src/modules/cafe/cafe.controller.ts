import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CafeKotStatus, CafePurchaseOrderStatus } from '@prisma/client';
import { Request } from 'express';
import { AuthService } from '../auth/auth.service';
import { TenantTeamService } from '../auth/tenant-team.service';
import {
  Public,
  RequireAnyPermissions,
  RequirePermissions,
} from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { TenantContext, AuthenticatedUser } from '@gumasta/types';
import { CafeService } from './cafe.service';
import { CafeOrderService } from './cafe-order.service';
import { CafeInventoryService } from './cafe-inventory.service';
import { CafeStaffService } from './cafe-staff.service';
import { CafeAccountingService } from './cafe-accounting.service';
import { CafeTeamService } from './cafe-team.service';
import { CafePayrollService } from './cafe-payroll.service';
import { CafePurchaseService } from './cafe-purchase.service';
import { CafeCashService } from './cafe-cash.service';
import { CafeStaffAttendanceService } from './cafe-staff-attendance.service';
import { CafeWorkStateService } from './cafe-work-state.service';
import { CafeBankAccountService } from './cafe-bank-account.service';
import { CafeVoiceBillingService } from './cafe-voice-billing.service';
import { CafeVoiceMenuSearchService } from './cafe-voice-menu-search.service';
import { CafeVoiceAliasService } from './cafe-voice-alias.service';
import { CafeVoiceAliasAiService } from './cafe-voice-alias-ai.service';
import { GenerateCafeVoiceAliasesDto } from './dto/cafe-voice-alias-generate.dto';
import { CafeVoiceCommandDto } from './dto/cafe-voice.dto';
import {
  CreateCafeMenuItemAliasDto,
  UpdateCafeMenuItemAliasDto,
} from './dto/cafe-voice-alias.dto';
import { CafeVoiceEngineService } from './cafe-voice-engine.service';
import {
  CafeVoiceIntentDto,
  CafeVoiceTranscribeDto,
  CafeVoiceUtteranceDto,
} from './dto/cafe-voice-engine.dto';
import { CafeVoiceCheckoutService } from './cafe-voice-checkout.service';
import { CafeVoiceFinalizeDto, CafeVoiceSettleDto } from './dto/cafe-voice-finalize.dto';
import { CreateCafeBankAccountDto, UpdateCafeBankAccountDto } from './dto/cafe-bank.dto';
import { isCafeOwnerUser } from './cafe-user.util';
import {
  CreateCafeBankDepositDto,
  CreateCafeExpenseDto,
  ReviewCafeCashHandoverDto,
  SubmitCafeCashHandoverDto,
  CloseCafeCounterDto,
  OpenCafeCounterDto,
  ReceiveCafeCashHandoverDto,
  UpsertCafeCashSessionDto,
} from './dto/cafe-cash.dto';
import {
  CafePurchaseInvoiceDto,
  CafePurchasePaymentDto,
  CafeSupplierDto,
  CreateCafePurchaseOrderDto,
  CreateCafePurchaseReceiptDto,
  RejectCafePurchaseOrderDto,
  UpdateCafePurchaseOrderDto,
} from './dto/cafe-purchase.dto';
import {
  AssignCafePassDto,
  CafeCustomerDto,
  CafeDeliveryLocationDto,
  CafeLoginDto,
  CafeMenuCategoryDto,
  CafeMenuItemAvailabilityDto,
  CafeMenuItemDto,
  CafeTableDto,
  CreateCafeOrderDto,
  CreateCafePassPlanDto,
  SettleCafeOrderDto,
  UpdateCafeDeliveryStatusDto,
  UpdateCafeMenuCategoryDto,
  UpdateCafeMenuItemDto,
  UpdateCafeSettingsDto,
  CafeRawMaterialDto,
  CafeStockMovementDto,
  CafeStaffDto,
  CafeStaffAttendanceDto,
  InviteCafeStaffDto,
  UpdateCafeTeamUserDto,
  InviteCafeAccountantDto,
  UpdateCafePassDto,
  CafeTvSlideDto,
  CafePayrollPeriodDto,
} from './dto/cafe.dto';

@ApiTags('Cafe')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('cafe')
export class CafeController {
  constructor(
    private readonly cafe: CafeService,
    private readonly orders: CafeOrderService,
    private readonly auth: AuthService,
    private readonly inventory: CafeInventoryService,
    private readonly staff: CafeStaffService,
    private readonly accounting: CafeAccountingService,
    private readonly team: CafeTeamService,
    private readonly tenantTeam: TenantTeamService,
    private readonly payroll: CafePayrollService,
    private readonly purchases: CafePurchaseService,
    private readonly cash: CafeCashService,
    private readonly staffAttendance: CafeStaffAttendanceService,
    private readonly workState: CafeWorkStateService,
    private readonly bankAccounts: CafeBankAccountService,
    private readonly voiceBilling: CafeVoiceBillingService,
    private readonly voiceMenuSearch: CafeVoiceMenuSearchService,
    private readonly voiceAliases: CafeVoiceAliasService,
    private readonly voiceAliasAi: CafeVoiceAliasAiService,
    private readonly voiceEngine: CafeVoiceEngineService,
    private readonly voiceCheckout: CafeVoiceCheckoutService,
  ) {}

  @Public()
  @Get('public/login-scope')
  @ApiOperation({ summary: 'Resolve cafe tenant + branding from browser host' })
  async loginScope(@Req() req: Request) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    return this.cafe.getPublicLoginScope(host);
  }

  @Public()
  @Get('public/canonical-redirect')
  @ApiOperation({ summary: '301 target when slug host should use tenant custom domain' })
  async canonicalRedirect(@Req() req: Request, @Query('path') path?: string) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    return this.cafe.getCanonicalRedirect(host, path?.trim() || '/cafe/login');
  }

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cafe counter login (mobile + MPIN)' })
  async login(@Body() dto: CafeLoginDto, @Req() req: Request) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    let tenantId: string | undefined;
    try {
      tenantId = await this.cafe.resolveTenantIdFromHost(host);
    } catch {
      tenantId = undefined;
    }
    return this.auth.loginWithMobile(
      { mobile: dto.mobile, mpin: dto.mpin },
      req.ip,
      req.headers['user-agent'],
      { industryCode: 'CAFE_OFFICE', ...(tenantId ? { tenantId } : {}) },
    );
  }

  @Get('dashboard')
  @RequireAnyPermissions('cafe.read', 'cafe.billing')
  @ApiOperation({ summary: 'Dashboard stats' })
  dashboard(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.cafe.dashboard(ctx.tenantId, user);
  }

  @Get('work-state/me')
  @RequireAnyPermissions('cafe.read', 'cafe.billing', 'cafe.cash.shift')
  @ApiOperation({ summary: 'Authoritative attendance + counter + billing + checkout state' })
  myWorkState(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.workState.getMyWorkState(ctx.tenantId, user);
  }

  @Get('attendance/me')
  @RequireAnyPermissions('cafe.read', 'cafe.billing', 'cafe.cash.shift')
  @ApiOperation({ summary: 'Self attendance context (staff roster link, geo, today punch)' })
  myAttendance(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.staffAttendance.selfContext(ctx.tenantId, user);
  }

  @Post('attendance/punch')
  @RequireAnyPermissions('cafe.read', 'cafe.billing', 'cafe.cash.shift')
  @UseInterceptors(FileInterceptor('photo'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Face check-in / check-out (staff roster + enrolled face required)' })
  attendancePunch(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('punchType') punchType: 'CHECK_IN' | 'CHECK_OUT',
    @Body('latitude') latitude?: string,
    @Body('longitude') longitude?: string,
    @Req() req?: Request,
  ) {
    if (!file) throw new BadRequestException('photo is required');
    if (punchType !== 'CHECK_IN' && punchType !== 'CHECK_OUT') {
      throw new BadRequestException('punchType must be CHECK_IN or CHECK_OUT');
    }
    const publicBase = `${req?.protocol ?? 'http'}://${req?.get('host') ?? 'localhost'}`;
    const lat = latitude != null && latitude !== '' ? Number(latitude) : undefined;
    const lng = longitude != null && longitude !== '' ? Number(longitude) : undefined;
    return this.staffAttendance.selfPunch(
      ctx.tenantId,
      user,
      punchType,
      file,
      publicBase,
      lat,
      lng,
    );
  }

  @Get('settings')
  @RequirePermissions('cafe.read')
  settings(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.settings(ctx.tenantId);
  }

  @Put('settings')
  @RequirePermissions('cafe.manage')
  updateSettings(@GetTenantContext() ctx: TenantContext, @Body() dto: UpdateCafeSettingsDto) {
    return this.cafe.updateSettings(ctx.tenantId, dto);
  }

  @Post('settings/logo')
  @RequirePermissions('cafe.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload company / cafe logo for bills and branding' })
  uploadBrandingLogo(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    const proto =
      (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol;
    const host = req.get('host') || 'localhost:3000';
    const base =
      process.env.PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      `${proto}://${host}`;
    return this.cafe.uploadBrandingLogo(ctx.tenantId, file, base);
  }

  @Post('printers/test')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Send test print to WiFi thermal printer (port 9100)' })
  testPrinter(@GetTenantContext() ctx: TenantContext, @Body() body: { target?: 'kot' | 'bill'; printerUrl?: string }) {
    return this.cafe.testPrinter(ctx.tenantId, body.target ?? 'bill', body.printerUrl);
  }

  @Get('menu')
  @RequirePermissions('cafe.read')
  menu(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.menu(ctx.tenantId);
  }

  @Get('menu/billing')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Billing menu — includes sold-out items for counter toggle' })
  menuBilling(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.menuForBilling(ctx.tenantId);
  }

  @Get('menu/running')
  @RequirePermissions('cafe.read')
  @ApiOperation({ summary: 'Today’s top-selling menu items (IST) for bill screen' })
  runningMenu(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.runningMenuItems(ctx.tenantId);
  }

  @Get('menu/manage')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Full menu for admin (includes inactive categories/items)' })
  menuManage(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.menuManage(ctx.tenantId);
  }

  @Post('menu/categories')
  @RequirePermissions('cafe.manage')
  createCategory(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CafeMenuCategoryDto,
  ) {
    if (!isCafeOwnerUser(user)) throw new ForbiddenException('Only owner can manage categories');
    return this.cafe.createCategory(ctx.tenantId, dto);
  }

  @Put('menu/categories/:id')
  @RequirePermissions('cafe.manage')
  updateCategory(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafeMenuCategoryDto,
  ) {
    if (!isCafeOwnerUser(user)) throw new ForbiddenException('Only owner can manage categories');
    return this.cafe.updateCategory(ctx.tenantId, id, dto);
  }

  @Delete('menu/categories/:id')
  @RequirePermissions('cafe.manage')
  @HttpCode(HttpStatus.OK)
  deleteCategory(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (!isCafeOwnerUser(user)) throw new ForbiddenException('Only owner can delete categories');
    return this.cafe.deleteMenuCategory(ctx.tenantId, id);
  }

  @Post('menu/items')
  @RequirePermissions('cafe.manage')
  createMenuItem(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CafeMenuItemDto,
  ) {
    if (!isCafeOwnerUser(user)) throw new ForbiddenException('Only owner can create menu items');
    return this.cafe.createMenuItem(ctx.tenantId, dto);
  }

  @Put('menu/items/:id')
  @RequirePermissions('cafe.manage')
  updateMenuItem(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafeMenuItemDto,
  ) {
    if (!isCafeOwnerUser(user)) throw new ForbiddenException('Only owner can update menu items');
    return this.cafe.updateMenuItem(ctx.tenantId, id, dto);
  }

  @Delete('menu/items/:id')
  @RequirePermissions('cafe.manage')
  @HttpCode(HttpStatus.OK)
  deleteMenuItem(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (!isCafeOwnerUser(user)) throw new ForbiddenException('Only owner can delete menu items');
    return this.cafe.deleteMenuItem(ctx.tenantId, id);
  }

  @Patch('menu/items/:id/availability')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Mark menu item sold out or available (counter)' })
  setMenuItemAvailability(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CafeMenuItemAvailabilityDto,
  ) {
    return this.cafe.updateMenuItem(ctx.tenantId, id, { isActive: dto.available });
  }

  @Post('menu/items/:id/generate-image')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Generate food photo via Gemini Imagen' })
  generateItemImage(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cafe.generateMenuItemImage(ctx.tenantId, id);
  }

  @Post('menu/items/:id/image')
  @RequirePermissions('cafe.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload menu item photo manually' })
  uploadItemImage(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    const proto =
      (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol;
    const host = req.get('host') || 'localhost:3000';
    const base =
      process.env.PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      `${proto}://${host}`;
    return this.cafe.uploadMenuItemImage(ctx.tenantId, id, file, base);
  }

  @Get('menu/ai-status')
  @RequirePermissions('cafe.read')
  menuAiStatus() {
    return { enabled: this.cafe.isImageAiEnabled() };
  }

  @Get('tables')
  @RequirePermissions('cafe.read')
  tables(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.tables(ctx.tenantId);
  }

  @Post('tables')
  @RequirePermissions('cafe.manage')
  createTable(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeTableDto) {
    return this.cafe.createTable(ctx.tenantId, dto);
  }

  @Get('orders')
  @RequirePermissions('cafe.billing')
  listOrders(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.orders(ctx.tenantId);
  }

  @Post('orders')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Create order — auto token + KOT' })
  createOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCafeOrderDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.orders.createOrder(ctx.tenantId, dto, user.id);
  }

  @Post('orders/:id/kot')
  @RequirePermissions('cafe.billing')
  sendKot(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.sendKot(ctx.tenantId, id);
  }

  @Post('orders/:id/settle')
  @RequirePermissions('cafe.billing')
  settle(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SettleCafeOrderDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.orders.settleOrder(ctx.tenantId, id, dto, user.id);
  }

  @Post('voice/session')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Start a server-side voice billing draft cart' })
  createVoiceSession(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceBilling.createSession(ctx.tenantId, user.id);
  }

  @Get('voice/session/:id')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Get voice draft cart state (server totals)' })
  getVoiceSession(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.voiceBilling.getSession(ctx.tenantId, user.id, id);
  }

  @Post('voice/session/:id/clear')
  @RequirePermissions('cafe.billing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear voice draft cart and end session' })
  clearVoiceSession(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceBilling.clearSession(ctx.tenantId, user.id, id);
  }

  @Post('voice/command')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Apply idempotent voice billing command to draft cart' })
  voiceCommand(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CafeVoiceCommandDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceBilling.applyCommand(ctx.tenantId, user.id, dto);
  }

  @Post('voice/transcribe')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Transcribe hotel voice billing audio (Whisper)' })
  voiceTranscribe(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CafeVoiceTranscribeDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceEngine.transcribe(dto);
  }

  @Post('voice/utterance')
  @RequirePermissions('cafe.billing')
  @ApiOperation({
    summary: 'Fast path: transcribe + intent + cart command in one request',
  })
  voiceUtterance(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CafeVoiceUtteranceDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceBilling.processUtterance(ctx.tenantId, user.id, dto);
  }

  @Post('voice/intent')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Extract billing intent from transcript (no cart mutation)' })
  voiceIntent(@GetUser() user: AuthenticatedUser, @Body() dto: CafeVoiceIntentDto) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    if (dto.audioBase64 && !dto.transcript) {
      return this.voiceEngine.transcribeAndExtract({
        audioBase64: dto.audioBase64,
        mimeType: dto.mimeType,
        menuHint: dto.menuHint,
        hasPendingCandidates: dto.hasPendingCandidates,
      });
    }
    if (!dto.transcript?.trim()) {
      throw new BadRequestException('transcript or audioBase64 required');
    }
    return this.voiceEngine.extractIntent(dto.transcript, {
      hasPendingCandidates: dto.hasPendingCandidates,
    });
  }

  @Post('voice/session/:id/finalize')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Finalize voice draft into CafeOrder (idempotent)' })
  voiceFinalize(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CafeVoiceFinalizeDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceCheckout.finalize(ctx.tenantId, user.id, id, dto);
  }

  @Post('voice/session/:id/settle')
  @RequirePermissions('cafe.billing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Settle payment for finalized voice session order' })
  voiceSettle(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CafeVoiceSettleDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner account cannot bill — use manager or counter login');
    }
    return this.voiceCheckout.settleSession(ctx.tenantId, user.id, id, dto);
  }

  @Get('voice/catalog-search')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Search menu for voice billing (top candidates only)' })
  @ApiQuery({ name: 'q', required: true })
  voiceCatalogSearch(@GetTenantContext() ctx: TenantContext, @Query('q') q: string) {
    return this.voiceMenuSearch.searchCatalog(ctx.tenantId, q ?? '');
  }

  @Get('menu/items/:menuItemId/aliases')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'List voice aliases for a menu item' })
  listMenuItemVoiceAliases(
    @GetTenantContext() ctx: TenantContext,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
  ) {
    return this.voiceAliases.listForMenuItem(ctx.tenantId, menuItemId);
  }

  @Post('menu/items/:menuItemId/aliases')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Add merchant voice alias for a menu item' })
  createMenuItemVoiceAlias(
    @GetTenantContext() ctx: TenantContext,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @Body() dto: CreateCafeMenuItemAliasDto,
  ) {
    return this.voiceAliases.create(ctx.tenantId, menuItemId, dto);
  }

  @Patch('menu/items/:menuItemId/aliases/:aliasId')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Update voice alias' })
  updateMenuItemVoiceAlias(
    @GetTenantContext() ctx: TenantContext,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @Param('aliasId', ParseUUIDPipe) aliasId: string,
    @Body() dto: UpdateCafeMenuItemAliasDto,
  ) {
    return this.voiceAliases.update(ctx.tenantId, menuItemId, aliasId, dto);
  }

  @Delete('menu/items/:menuItemId/aliases/:aliasId')
  @RequirePermissions('cafe.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate voice alias' })
  deleteMenuItemVoiceAlias(
    @GetTenantContext() ctx: TenantContext,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @Param('aliasId', ParseUUIDPipe) aliasId: string,
  ) {
    return this.voiceAliases.deactivate(ctx.tenantId, menuItemId, aliasId);
  }

  @Post('voice/aliases/generate')
  @RequirePermissions('cafe.manage')
  @ApiOperation({
    summary: 'AI-generate voice aliases from menu (venue type + industry aware)',
  })
  generateVoiceAliases(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: GenerateCafeVoiceAliasesDto,
  ) {
    return this.voiceAliasAi.generateAliases(ctx.tenantId, {
      menuItemId: dto.menuItemId,
      regenerate: dto.regenerate,
      batchSize: dto.batchSize,
    });
  }

  @Get('orders/:id/print/kots')
  @RequirePermissions('cafe.billing')
  printOrderKots(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.orderKotPrintHtmls(ctx.tenantId, id, true);
  }

  @Get('kots')
  @RequirePermissions('cafe.read')
  @ApiQuery({ name: 'status', required: false, enum: CafeKotStatus })
  kots(@GetTenantContext() ctx: TenantContext, @Query('status') status?: CafeKotStatus) {
    return this.orders.listKots(ctx.tenantId, status);
  }

  @Put('kots/:id/status')
  @RequirePermissions('cafe.read')
  kotStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: CafeKotStatus,
  ) {
    return this.orders.updateKotStatus(ctx.tenantId, id, status);
  }

  @Put('kots/:id/ready-items')
  @RequirePermissions('cafe.read')
  @ApiOperation({ summary: 'Mark KOT line(s) ready — partial or full token kitchen complete' })
  kotReadyItems(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { indexes?: number[]; all?: boolean },
  ) {
    return this.orders.markKotItemsReady(ctx.tenantId, id, body);
  }

  @Get('kots/:id/print')
  @RequirePermissions('cafe.billing')
  kotPrint(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.kotPrintHtml(ctx.tenantId, id);
  }

  @Get('tokens/active')
  @RequirePermissions('cafe.read')
  activeTokens(@GetTenantContext() ctx: TenantContext) {
    return this.orders.activeTokens(ctx.tenantId);
  }

  @Get('tokens/queue')
  @RequirePermissions('cafe.read')
  @ApiOperation({ summary: 'Open orders — workflow from cafe settings (STANDARD or SIMPLE)' })
  tokenQueue(@GetTenantContext() ctx: TenantContext) {
    return this.orders.tokenQueue(ctx.tenantId);
  }

  @Post('orders/:orderId/ready')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Mark entire order ready (all KOT lines) — simple workflow' })
  markOrderReady(
    @GetTenantContext() ctx: TenantContext,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.orders.markOrderReady(ctx.tenantId, orderId);
  }

  @Post('orders/:orderId/serve')
  @RequirePermissions('cafe.billing')
  @ApiOperation({ summary: 'Mark token order handed to customer (closes token)' })
  serveOrder(
    @GetTenantContext() ctx: TenantContext,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.orders.serveOrder(ctx.tenantId, orderId);
  }

  @Post('passes/:id/otp')
  @RequirePermissions('cafe.billing')
  passOtp(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cafe.generatePassOtp(ctx.tenantId, id);
  }

  @Get('passes/plans')
  @RequirePermissions('cafe.read')
  passPlans(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.passPlans(ctx.tenantId);
  }

  @Get('passes/groups')
  @RequirePermissions('cafe.passes')
  @ApiOperation({ summary: 'Pass item groups from menu tags' })
  passGroups(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.passGroups(ctx.tenantId);
  }

  @Post('passes/plans')
  @RequirePermissions('cafe.passes')
  createPassPlan(@GetTenantContext() ctx: TenantContext, @Body() dto: CreateCafePassPlanDto) {
    return this.cafe.createPassPlan(ctx.tenantId, dto);
  }

  @Get('passes')
  @RequirePermissions('cafe.passes')
  @ApiQuery({ name: 'includeExpired', required: false })
  customerPasses(
    @GetTenantContext() ctx: TenantContext,
    @Query('includeExpired') includeExpired?: string,
  ) {
    return this.cafe.customerPasses(ctx.tenantId, includeExpired === 'true');
  }

  @Put('passes/:id')
  @RequirePermissions('cafe.passes')
  @ApiOperation({ summary: 'Extend pass expiry or deactivate' })
  updatePass(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafePassDto,
  ) {
    return this.cafe.updatePass(ctx.tenantId, id, dto);
  }

  @Get('passes/lookup')
  @RequirePermissions('cafe.billing')
  @ApiQuery({ name: 'mobile', required: false })
  @ApiQuery({ name: 'passId', required: false, description: 'UUID from pass QR' })
  lookupPass(
    @GetTenantContext() ctx: TenantContext,
    @Query('mobile') mobile?: string,
    @Query('passId') passId?: string,
  ) {
    if (passId?.trim()) return this.cafe.lookupPassById(ctx.tenantId, passId.trim());
    if (mobile?.trim()) return this.cafe.lookupPassByMobile(ctx.tenantId, mobile.trim());
    return { found: false as const, message: 'Provide mobile or passId' };
  }

  @Post('passes/assign')
  @RequirePermissions('cafe.passes')
  assignPass(@GetTenantContext() ctx: TenantContext, @Body() dto: AssignCafePassDto) {
    return this.cafe.assignPass(ctx.tenantId, dto);
  }

  @Get('passes/:id/share')
  @RequirePermissions('cafe.passes')
  passShareCard(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cafe.passShareCard(ctx.tenantId, id);
  }

  @Get('passes/:id')
  @RequirePermissions('cafe.passes')
  @ApiOperation({ summary: 'Pass detail for admin (includes expired)' })
  getPass(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cafe.getPassAdmin(ctx.tenantId, id);
  }

  @Get('customers')
  @RequirePermissions('cafe.billing')
  customers(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.customers(ctx.tenantId);
  }

  @Get('customers/lookup')
  @RequirePermissions('cafe.billing')
  @ApiQuery({ name: 'mobile', required: true })
  lookupCreditCustomer(@GetTenantContext() ctx: TenantContext, @Query('mobile') mobile: string) {
    return this.cafe.lookupCreditCustomer(ctx.tenantId, mobile);
  }

  @Post('customers')
  @RequirePermissions('cafe.manage')
  createCustomer(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeCustomerDto) {
    return this.cafe.createCustomer(ctx.tenantId, dto);
  }

  @Get('delivery/locations')
  @RequirePermissions('cafe.read')
  deliveryLocations(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.deliveryLocations(ctx.tenantId);
  }

  @Post('delivery/locations')
  @RequirePermissions('cafe.manage')
  createDeliveryLocation(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CafeDeliveryLocationDto,
  ) {
    return this.cafe.createDeliveryLocation(ctx.tenantId, dto);
  }

  @Get('delivery/queue')
  @RequirePermissions('cafe.billing')
  deliveryQueue(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.deliveryQueue(ctx.tenantId);
  }

  @Put('delivery/orders/:id/status')
  @RequirePermissions('cafe.billing')
  updateDeliveryStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafeDeliveryStatusDto,
  ) {
    return this.cafe.updateDeliveryStatus(ctx.tenantId, id, dto.status);
  }

  @Public()
  @Get('public/config')
  @ApiQuery({ name: 'slug', required: true })
  publicConfig(@Query('slug') slug: string) {
    return this.cafe.publicConfig(slug);
  }

  @Public()
  @Get('public/tokens')
  @ApiQuery({ name: 'slug', required: true })
  publicTokens(@Query('slug') slug: string) {
    return this.cafe.publicActiveTokens(slug);
  }

  // ── Team & roles ──────────────────────────────────────────────

  @Get('team/roles')
  @RequirePermissions('identity.user.read')
  listRoles(@GetTenantContext() ctx: TenantContext) {
    return this.team.listRoles(ctx.tenantId);
  }

  @Get('team/users')
  @RequirePermissions('identity.user.read')
  listTeam(@GetTenantContext() ctx: TenantContext) {
    return this.team.listTeam(ctx.tenantId);
  }

  @Post('team/invite')
  @RequirePermissions('identity.user.create')
  inviteStaff(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: InviteCafeStaffDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.team.inviteStaff(ctx.tenantId, dto, user.id);
  }

  @Put('team/users/:id')
  @RequirePermissions('identity.user.create')
  updateTeamUser(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafeTeamUserDto,
  ) {
    return this.team.updateUser(ctx.tenantId, id, dto);
  }

  @Delete('team/users/:id')
  @RequirePermissions('identity.user.create')
  removeTeamUser(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.team.deactivateUser(ctx.tenantId, id, user.id);
  }

  @Get('team/accountants')
  @RequirePermissions('accounting.ca.manage')
  listAccountants(@GetTenantContext() ctx: TenantContext) {
    return this.tenantTeam.listAccountants(ctx.tenantId);
  }

  @Post('team/accountants')
  @RequirePermissions('accounting.ca.manage')
  inviteAccountant(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: InviteCafeAccountantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantTeam.inviteAccountant(ctx.tenantId, dto, user.id);
  }

  // ── Inventory ─────────────────────────────────────────────────

  @Get('inventory/materials')
  @RequireAnyPermissions('cafe.inventory', 'cafe.inventory.consume')
  listMaterials(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const inc = includeInactive === 'true';
    const canManageMaterials =
      user.permissions?.includes('cafe.manage') ||
      user.roles?.some((r) => r.code === 'CAFE_MANAGER' || r.code === 'TENANT_ADMIN');
    if (inc && !canManageMaterials) {
      throw new ForbiddenException('cafe.manage required to list inactive materials');
    }
    return this.inventory.listMaterials(ctx.tenantId, inc);
  }

  @Post('inventory/materials')
  @RequirePermissions('cafe.inventory')
  createMaterial(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeRawMaterialDto) {
    return this.inventory.createMaterial(ctx.tenantId, dto);
  }

  @Put('inventory/materials/:id')
  @RequirePermissions('cafe.inventory')
  updateMaterial(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CafeRawMaterialDto>,
  ) {
    return this.inventory.updateMaterial(ctx.tenantId, id, dto);
  }

  @Post('inventory/movements')
  @RequireAnyPermissions('cafe.inventory', 'cafe.inventory.consume')
  recordMovement(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CafeStockMovementDto,
  ) {
    const fullInventory = user.permissions?.includes('cafe.inventory');
    if (!fullInventory) {
      if (dto.movementType !== 'CONSUMPTION') {
        throw new ForbiddenException('Kitchen staff can only log consumption');
      }
    }
    return this.inventory.recordMovement(ctx.tenantId, dto);
  }

  @Get('inventory/movements')
  @RequireAnyPermissions('cafe.inventory', 'cafe.inventory.consume')
  listMovements(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('materialId') materialId?: string,
  ) {
    const kitchenOnly = !user.permissions?.includes('cafe.inventory');
    return this.inventory.listMovements(ctx.tenantId, materialId, kitchenOnly);
  }

  // ── Staff roster & attendance ───────────────────────────────────

  @Get('staff')
  @RequirePermissions('cafe.staff')
  listStaff(@GetTenantContext() ctx: TenantContext) {
    return this.staff.listStaff(ctx.tenantId);
  }

  @Post('staff')
  @RequirePermissions('cafe.staff')
  createStaff(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeStaffDto) {
    return this.staff.createStaff(ctx.tenantId, dto);
  }

  @Put('staff/:id')
  @RequirePermissions('cafe.staff')
  updateStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CafeStaffDto>,
  ) {
    return this.staff.updateStaff(ctx.tenantId, id, dto);
  }

  @Post('staff/me/face-enrollment')
  @RequireAnyPermissions('cafe.read', 'cafe.billing', 'cafe.cash.shift')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Employee submits face photo — pending cafe admin approval',
  })
  submitSelfFaceEnrollment(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Req() req?: Request,
  ) {
    if (!file) throw new BadRequestException('photo is required');
    const publicBase = `${req?.protocol ?? 'http'}://${req?.get('host') ?? 'localhost'}`;
    return this.staffAttendance.submitSelfFaceEnrollment(ctx.tenantId, user, file, publicBase);
  }

  @Get('staff/face-enrollments/pending')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Face enrollment queue — cafe owner / admin only' })
  pendingFaceEnrollments(@GetTenantContext() ctx: TenantContext) {
    return this.staffAttendance.listPendingFaceEnrollments(ctx.tenantId);
  }

  @Post('staff/:id/face-enrollment/review')
  @RequirePermissions('cafe.manage')
  @ApiOperation({ summary: 'Approve or reject employee face enrollment (admin)' })
  reviewFaceEnrollment(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision?: 'APPROVED' | 'REJECTED' },
  ) {
    const decision = body?.decision;
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      throw new BadRequestException('decision must be APPROVED or REJECTED');
    }
    return this.staffAttendance.reviewFaceEnrollment(ctx.tenantId, id, user.id, decision);
  }

  @Post('staff/:id/face-photo')
  @RequirePermissions('cafe.staff')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Submit employee face photo on roster — awaits cafe admin approval',
  })
  enrollStaffFacePhoto(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req?: Request,
  ) {
    if (!file) throw new BadRequestException('photo is required');
    const publicBase = `${req?.protocol ?? 'http'}://${req?.get('host') ?? 'localhost'}`;
    return this.staffAttendance.enrollStaffPhoto(ctx.tenantId, id, file, publicBase);
  }

  @Get('staff/attendance/today')
  @RequirePermissions('cafe.staff')
  todayAttendance(@GetTenantContext() ctx: TenantContext) {
    return this.staff.todayAttendance(ctx.tenantId);
  }

  @Post('staff/attendance')
  @RequirePermissions('cafe.staff')
  markAttendance(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeStaffAttendanceDto) {
    return this.staff.markAttendance(ctx.tenantId, dto);
  }

  @Get('hrm/payroll/preview')
  @RequirePermissions('cafe.staff')
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  payrollPreview(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.payroll.payrollPreview(ctx.tenantId, from, to);
  }

  @Post('hrm/payroll/runs')
  @RequirePermissions('cafe.staff')
  createPayrollRun(@GetTenantContext() ctx: TenantContext, @Body() dto: CafePayrollPeriodDto) {
    return this.payroll.createPayrollRun(ctx.tenantId, dto);
  }

  @Get('hrm/payroll/runs')
  @RequirePermissions('cafe.staff')
  listPayrollRuns(@GetTenantContext() ctx: TenantContext) {
    return this.payroll.listPayrollRuns(ctx.tenantId);
  }

  @Get('hrm/payroll/runs/:id')
  @RequirePermissions('cafe.staff')
  getPayrollRun(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.payroll.getPayrollRun(ctx.tenantId, id);
  }

  @Post('hrm/payroll/runs/:id/approve')
  @RequirePermissions('cafe.staff')
  approvePayrollRun(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.payroll.updatePayrollStatus(ctx.tenantId, id, 'APPROVED');
  }

  @Post('hrm/payroll/runs/:id/paid')
  @RequirePermissions('cafe.staff')
  markPayrollPaid(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.payroll.updatePayrollStatus(ctx.tenantId, id, 'PAID');
  }

  // ── Accounting & reports ────────────────────────────────────────

  @Get('accounting/gst/summary')
  @RequirePermissions('accounting.gstr1.read')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  gstSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.gstSummary(ctx.tenantId, from, to);
  }

  @Get('reports/kitchen-day')
  @RequirePermissions('cafe.read')
  @ApiQuery({ name: 'date', required: false, description: 'YYYY-MM-DD, default today (IST calendar day)' })
  kitchenDay(@GetTenantContext() ctx: TenantContext, @Query('date') date?: string) {
    return this.accounting.kitchenDay(ctx.tenantId, date);
  }

  @Get('reports/analytics')
  @RequirePermissions('cafe.read')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  analytics(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.analytics(ctx.tenantId, from, to);
  }

  @Get('reports/profit-loss')
  @RequirePermissions('cafe.read')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async profitLoss(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { start, end } = (() => {
      const now = new Date();
      const f = from ?? new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const t = to ?? now.toISOString().slice(0, 10);
      return {
        start: new Date(`${f}T00:00:00+05:30`),
        end: new Date(`${t}T23:59:59+05:30`),
      };
    })();
    const laborCost = await this.payroll.laborCostForPeriod(ctx.tenantId, start, end);
    return this.accounting.profitLoss(ctx.tenantId, from, to, laborCost);
  }

  @Get('reports/insights')
  @RequirePermissions('cafe.read')
  @ApiQuery({ name: 'days', required: false })
  insights(@GetTenantContext() ctx: TenantContext, @Query('days') days?: string) {
    return this.accounting.insights(ctx.tenantId, days ? Number(days) : 30);
  }

  @Get('reports/bills')
  @RequirePermissions('cafe.read')
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  listBills(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.listBills(ctx.tenantId, from, to);
  }

  // ── TV slides admin ─────────────────────────────────────────────

  @Get('tv/slides')
  @RequirePermissions('cafe.manage')
  listTvSlides(@GetTenantContext() ctx: TenantContext) {
    return this.cafe.listTvSlides(ctx.tenantId);
  }

  @Post('tv/slides')
  @RequirePermissions('cafe.manage')
  createTvSlide(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeTvSlideDto) {
    return this.cafe.createTvSlide(ctx.tenantId, dto);
  }

  @Put('tv/slides/:id')
  @RequirePermissions('cafe.manage')
  updateTvSlide(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CafeTvSlideDto>,
  ) {
    return this.cafe.updateTvSlide(ctx.tenantId, id, dto);
  }

  @Delete('tv/slides/:id')
  @RequirePermissions('cafe.manage')
  deleteTvSlide(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cafe.deleteTvSlide(ctx.tenantId, id);
  }

  // ── Suppliers & purchases ─────────────────────────────────────

  @Get('suppliers')
  @RequirePermissions('cafe.purchase.read')
  listSuppliers(
    @GetTenantContext() ctx: TenantContext,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.purchases.listSuppliers(ctx.tenantId, includeInactive === 'true');
  }

  @Post('suppliers')
  @RequirePermissions('cafe.purchase.create')
  createSupplier(@GetTenantContext() ctx: TenantContext, @Body() dto: CafeSupplierDto) {
    return this.purchases.createSupplier(ctx.tenantId, dto);
  }

  @Put('suppliers/:id')
  @RequirePermissions('cafe.purchase.create')
  updateSupplier(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CafeSupplierDto>,
  ) {
    return this.purchases.updateSupplier(ctx.tenantId, id, dto);
  }

  @Get('purchases/orders')
  @RequirePermissions('cafe.purchase.read')
  listPurchaseOrders(
    @GetTenantContext() ctx: TenantContext,
    @Query('status') status?: CafePurchaseOrderStatus,
  ) {
    return this.purchases.listOrders(ctx.tenantId, status);
  }

  @Post('purchases/orders')
  @RequirePermissions('cafe.purchase.create')
  createPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCafePurchaseOrderDto,
  ) {
    return this.purchases.createOrder(ctx.tenantId, dto, user.id);
  }

  @Get('purchases/orders/:id')
  @RequirePermissions('cafe.purchase.read')
  getPurchaseOrder(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchases.getOrderDetail(ctx.tenantId, id);
  }

  @Put('purchases/orders/:id')
  @RequirePermissions('cafe.purchase.create')
  updatePurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafePurchaseOrderDto,
  ) {
    return this.purchases.updateOrder(ctx.tenantId, id, dto);
  }

  @Post('purchases/orders/:id/submit')
  @RequirePermissions('cafe.purchase.create')
  submitPurchaseOrder(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchases.submitOrder(ctx.tenantId, id);
  }

  @Post('purchases/orders/:id/approve')
  @RequirePermissions('cafe.purchase.approve')
  approvePurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.purchases.approveOrder(ctx.tenantId, id, user.id);
  }

  @Post('purchases/orders/:id/reject')
  @RequirePermissions('cafe.purchase.approve')
  rejectPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectCafePurchaseOrderDto,
  ) {
    return this.purchases.rejectOrder(ctx.tenantId, id, user.id, dto.reason);
  }

  @Post('purchases/orders/:id/reopen')
  @RequirePermissions('cafe.purchase.create')
  reopenPurchaseOrder(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchases.reopenOrder(ctx.tenantId, id);
  }

  @Post('purchases/orders/:id/mark-ordered')
  @RequirePermissions('cafe.purchase.create')
  markPurchaseOrdered(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchases.markOrdered(ctx.tenantId, id);
  }

  @Post('purchases/orders/:id/receipts')
  @RequirePermissions('cafe.purchase.receive')
  createPurchaseReceipt(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCafePurchaseReceiptDto,
  ) {
    return this.purchases.createReceipt(ctx.tenantId, id, dto, user.id);
  }

  @Post('purchases/orders/:id/invoice')
  @RequirePermissions('cafe.purchase.create')
  recordPurchaseInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CafePurchaseInvoiceDto,
  ) {
    return this.purchases.recordInvoice(ctx.tenantId, id, dto);
  }

  @Post('purchases/orders/:id/payments')
  @RequirePermissions('cafe.purchase.create')
  recordPurchasePayment(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CafePurchasePaymentDto,
  ) {
    return this.purchases.recordPayment(ctx.tenantId, id, user.id, dto);
  }

  @Get('purchases/payments/pending')
  @RequirePermissions('cafe.cash.approve')
  @ApiOperation({ summary: 'Cash PO payments awaiting manager approval' })
  listPendingPurchasePayments(@GetTenantContext() ctx: TenantContext) {
    return this.purchases.listPendingCashPayments(ctx.tenantId);
  }

  @Post('purchases/payments/:paymentId/approve')
  @RequirePermissions('cafe.cash.approve')
  @ApiOperation({ summary: 'Approve cash payment from office cash account' })
  approvePurchasePayment(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
  ) {
    return this.purchases.approvePurchasePayment(ctx.tenantId, paymentId, user.id);
  }

  // ── Cash, deposits, expenses ──────────────────────────────────

  @Get('cash/pending-counts')
  @RequireAnyPermissions('cafe.cash.read', 'cafe.cash.approve')
  cashPendingCounts(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.cash.pendingCountsForViewer(ctx.tenantId, user);
  }

  @Put('cash/sessions')
  @RequirePermissions('cafe.cash.manage')
  upsertCashSession(@GetTenantContext() ctx: TenantContext, @Body() dto: UpsertCafeCashSessionDto) {
    return this.cash.upsertSession(ctx.tenantId, dto);
  }

  @Get('cash/counter/today')
  @RequireAnyPermissions('cafe.cash.read', 'cafe.billing')
  counterToday(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.cash.getTodayCounter(ctx.tenantId, user.id);
  }

  @Get('cash/counter/desk-summary')
  @RequireAnyPermissions('cafe.cash.read', 'cafe.billing')
  @ApiOperation({ summary: 'Counter session + shift sales + treasury ledger balances' })
  counterDeskSummary(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.cash.getCounterDeskSummary(ctx.tenantId, user.id);
  }

  @Post('cash/counter/open')
  @RequireAnyPermissions('cafe.cash.manage', 'cafe.cash.shift', 'cafe.manage', 'cafe.billing')
  openCounter(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: OpenCafeCounterDto,
  ) {
    if (isCafeOwnerUser(user)) {
      throw new ForbiddenException('Owner does not open counter — approve settlements and bank deposits');
    }
    return this.cash.openCounter(ctx.tenantId, user.id, dto);
  }

  @Post('cash/counter/close')
  @RequireAnyPermissions('cafe.cash.manage', 'cafe.cash.shift', 'cafe.billing')
  closeCounter(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CloseCafeCounterDto,
  ) {
    return this.cash.closeCounter(ctx.tenantId, user.id, dto, user);
  }

  @Post('cash/counter/settlement/nudge')
  @RequireAnyPermissions('cafe.cash.manage', 'cafe.cash.shift', 'cafe.billing')
  nudgeSettlementApproval(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.cash.nudgeSettlementApproval(ctx.tenantId, user.id);
  }

  @Get('cash/treasury/balances')
  @RequirePermissions('cafe.cash.read')
  @ApiOperation({ summary: 'Counter drawer, office cash, and bank ledger balances' })
  treasuryBalances(@GetTenantContext() ctx: TenantContext) {
    return this.cash.getTreasuryBalances(ctx.tenantId);
  }

  @Get('cash/treasury/summary')
  @RequirePermissions('cafe.cash.read')
  @ApiOperation({ summary: 'Cleared vs uncleared cash and pending handover buckets' })
  treasurySummary(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.cash.getTreasurySummary(ctx.tenantId, user);
  }

  @Get('cash/handover/preview')
  @RequirePermissions('cafe.cash.read')
  handoverPreview(@GetTenantContext() ctx: TenantContext, @Query('date') date: string) {
    return this.cash.handoverPreview(ctx.tenantId, date);
  }

  @Post('cash/handover')
  @RequirePermissions('cafe.cash.manage')
  submitHandover(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: SubmitCafeCashHandoverDto,
  ) {
    return this.cash.submitHandover(ctx.tenantId, user.id, dto);
  }

  @Get('cash/handovers')
  @RequireAnyPermissions('cafe.cash.read', 'cafe.cash.approve', 'cafe.billing')
  listHandovers(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.cash.listHandovers(ctx.tenantId, user);
  }

  @Post('cash/handovers/:id/receive')
  @RequirePermissions('cafe.cash.approve')
  @ApiOperation({ summary: 'Manager confirms physical cash received (uncleared, not yet cleared)' })
  receiveHandover(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveCafeCashHandoverDto,
  ) {
    return this.cash.receiveHandover(ctx.tenantId, id, user, dto);
  }

  @Post('cash/handovers/:id/approve')
  @RequirePermissions('cafe.cash.approve')
  approveHandover(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cash.approveHandover(ctx.tenantId, id, user);
  }

  @Post('cash/handovers/:id/reject')
  @RequirePermissions('cafe.cash.approve')
  rejectHandover(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCafeCashHandoverDto,
  ) {
    return this.cash.rejectHandover(ctx.tenantId, id, user.id, dto.reason);
  }

  @Get('finance/bank-accounts')
  @RequirePermissions('cafe.cash.read')
  @ApiOperation({ summary: 'Bank account master list with ledger balances' })
  listBankAccounts(@GetTenantContext() ctx: TenantContext) {
    return this.bankAccounts.list(ctx.tenantId);
  }

  @Post('finance/bank-accounts')
  @RequirePermissions('cafe.cash.manage')
  @ApiOperation({ summary: 'Create bank account (one-time setup); link UPI VPA' })
  createBankAccount(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateCafeBankAccountDto,
  ) {
    return this.bankAccounts.create(ctx.tenantId, dto);
  }

  @Put('finance/bank-accounts/:id')
  @RequirePermissions('cafe.cash.manage')
  updateBankAccount(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCafeBankAccountDto,
  ) {
    return this.bankAccounts.update(ctx.tenantId, id, dto);
  }

  @Get('finance/bank-accounts/:id/ledger')
  @RequirePermissions('cafe.cash.read')
  @ApiOperation({ summary: 'Credits/debits for one bank account' })
  bankAccountLedger(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bankAccounts.ledger(ctx.tenantId, id);
  }

  @Post('cash/deposits')
  @RequirePermissions('cafe.cash.manage')
  createDeposit(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCafeBankDepositDto,
  ) {
    return this.cash.createDeposit(ctx.tenantId, user.id, dto);
  }

  @Get('cash/deposits')
  @RequirePermissions('cafe.cash.read')
  listDeposits(@GetTenantContext() ctx: TenantContext) {
    return this.cash.listDeposits(ctx.tenantId);
  }

  @Post('cash/deposits/:id/approve')
  @RequirePermissions('cafe.cash.approve')
  approveDeposit(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cash.approveDeposit(ctx.tenantId, id, user.id);
  }

  @Post('cash/deposits/:id/verify')
  @RequirePermissions('cafe.cash.approve')
  verifyDeposit(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cash.verifyDeposit(ctx.tenantId, id, user.id);
  }

  @Post('cash/deposits/:id/reject')
  @RequirePermissions('cafe.cash.approve')
  rejectDeposit(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCafeCashHandoverDto,
  ) {
    return this.cash.rejectDeposit(ctx.tenantId, id, user.id, dto.reason);
  }

  @Post('expenses')
  @RequirePermissions('cafe.expense.manage')
  createExpense(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCafeExpenseDto,
  ) {
    return this.cash.createExpense(ctx.tenantId, user.id, dto);
  }

  @Get('expenses')
  @RequirePermissions('cafe.expense.read')
  listExpenses(@GetTenantContext() ctx: TenantContext, @Query('status') status?: string) {
    return this.cash.listExpenses(ctx.tenantId, status as never);
  }

  @Post('expenses/:id/submit')
  @RequirePermissions('cafe.expense.manage')
  submitExpense(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cash.submitExpense(ctx.tenantId, id);
  }

  @Post('expenses/:id/approve')
  @RequirePermissions('cafe.expense.approve')
  approveExpense(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cash.approveExpense(ctx.tenantId, id, user.id);
  }

  @Post('expenses/:id/reject')
  @RequirePermissions('cafe.expense.approve')
  rejectExpense(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCafeCashHandoverDto,
  ) {
    return this.cash.rejectExpense(ctx.tenantId, id, user.id, dto.reason);
  }
}
