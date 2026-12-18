import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from '../auth/auth.service';
import { TenantTeamService } from '../auth/tenant-team.service';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { SalonService } from './salon.service';
import { SalonPlatformService } from './salon-platform.service';
import {
  CreateSalonInvoiceDto,
  PublicBookDto,
  SellSalonPackageBodyDto,
  SendSalonInvoiceWhatsAppDto,
  SalonAppointmentDto,
  SalonCategoryDto,
  SalonClientDto,
  SalonCouponDto,
  SalonLoginDto,
  SalonMembershipDto,
  SalonPackageDto,
  SalonPayrollPeriodDto,
  SalonAttendanceDto,
  SalonRoomDto,
  SalonServiceDto,
  SalonStaffDto,
  StartSalonVisitDto,
  AddSalonVisitServiceDto,
  BulkAddSalonVisitServicesDto,
  UpdateSalonAppointmentStatusDto,
  UpdateSalonCategoryDto,
  UpdateSalonClientDto,
  UpdateSalonCouponDto,
  UpdateSalonPackageDto,
  UpdateSalonRoomDto,
  UpdateSalonServiceDto,
  UpdateSalonSettingsDto,
  UpdateSalonStaffDto,
  ValidateSalonCouponDto,
  InviteSalonAccountantDto,
} from './dto/salon.dto';

@ApiTags('Salon')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('salon')
export class SalonController {
  constructor(
    private readonly salon: SalonService,
    private readonly auth: AuthService,
    private readonly salonPlatform: SalonPlatformService,
    private readonly team: TenantTeamService,
  ) {}

  // ── Auth (RN + web) ────────────────────────────────────

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Salon staff login (mobile + MPIN)',
    description: 'Same tenant auth as ERP. Use accessToken for all /salon/* APIs.',
  })
  async login(@Body() dto: SalonLoginDto, @Req() req: Request) {
    const result = await this.auth.loginWithMobile(dto, req.ip, req.headers['user-agent'], {
      industryCode: 'SPA_SALON',
    });
    if (result.user?.tenantId) {
      await this.salonPlatform.assertSalonAccess(result.user.tenantId);
    }
    return {
      token: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      accessToken: result.tokens.accessToken,
      user: result.user,
    };
  }

  // ── Public booking (slug header) ───────────────────────

  @Public()
  @Get('public/config')
  @ApiOperation({ summary: 'Public salon config + menu (x-salon-slug or ?slug=)' })
  @ApiQuery({ name: 'slug', required: false })
  async publicConfig(
    @Query('slug') slug?: string,
    @Req() req?: Request,
  ) {
    const headerSlug = req?.headers['x-salon-slug'] as string | undefined;
    const host = req?.headers['x-salon-domain'] as string | undefined
      || req?.headers.host;
    const tenantId = await this.salon.resolveTenantId(slug || headerSlug, host);
    return this.salon.getPublicConfig(tenantId);
  }

  @Public()
  @Post('public/book')
  @ApiOperation({ summary: 'Public online booking' })
  @ApiQuery({ name: 'slug', required: false })
  async publicBook(
    @Body() dto: PublicBookDto,
    @Query('slug') slug?: string,
    @Req() req?: Request,
  ) {
    const headerSlug = req?.headers['x-salon-slug'] as string | undefined;
    const host = req?.headers['x-salon-domain'] as string | undefined
      || req?.headers.host;
    const tenantId = await this.salon.resolveTenantId(slug || headerSlug, host);
    return this.salon.publicBook(tenantId, dto);
  }

  // ── Dashboard & business tools ─────────────────────────

  @Get('dashboard')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Salon dashboard — today board, revenue, stats' })
  dashboard(@GetTenantContext() ctx: TenantContext) {
    return this.salon.dashboard(ctx.tenantId);
  }

  @Get('insights')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Business insights — top services, staff performance (30d)' })
  insights(@GetTenantContext() ctx: TenantContext) {
    return this.salon.businessInsights(ctx.tenantId);
  }

  // ── Settings ───────────────────────────────────────────

  @Get('settings')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Get salon settings / branding' })
  getSettings(@GetTenantContext() ctx: TenantContext) {
    return this.salon.getSettings(ctx.tenantId);
  }

  @Get('whatsapp/templates')
  @RequirePermissions('salon.read')
  @ApiOperation({
    summary: 'WhatsApp template status (tenant keys or global WHATSAPP_* env)',
  })
  whatsappTemplates(@GetTenantContext() ctx: TenantContext) {
    return this.salon.getWhatsAppTemplates(ctx.tenantId);
  }

  @Post('whatsapp/ensure-templates')
  @RequirePermissions('salon.manage')
  @ApiOperation({
    summary:
      'Create/request required Meta templates if missing (appointment + invoice)',
  })
  ensureWhatsAppTemplates(@GetTenantContext() ctx: TenantContext) {
    return this.salon.ensureWhatsAppTemplates(ctx.tenantId);
  }

  @Put('settings')
  @RequirePermissions('salon.manage')
  @ApiOperation({ summary: 'Update salon settings / branding / hours' })
  updateSettings(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: UpdateSalonSettingsDto,
  ) {
    return this.salon.updateSettings(ctx.tenantId, dto);
  }

  // ── Categories ─────────────────────────────────────────

  @Get('categories')
  @RequirePermissions('salon.read')
  listCategories(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listCategories(ctx.tenantId);
  }

  @Post('categories')
  @RequirePermissions('salon.manage')
  createCategory(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonCategoryDto,
  ) {
    return this.salon.createCategory(ctx.tenantId, dto);
  }

  @Put('categories/:id')
  @RequirePermissions('salon.manage')
  updateCategory(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonCategoryDto,
  ) {
    return this.salon.updateCategory(ctx.tenantId, id, dto);
  }

  @Delete('categories/:id')
  @RequirePermissions('salon.manage')
  deleteCategory(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.deleteCategory(ctx.tenantId, id);
  }

  // ── Services ───────────────────────────────────────────

  @Get('services')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'List salon services (menu)' })
  listServices(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listServices(ctx.tenantId);
  }

  @Post('services')
  @RequirePermissions('salon.manage')
  createService(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonServiceDto,
  ) {
    return this.salon.createService(ctx.tenantId, dto);
  }

  @Put('services/:id')
  @RequirePermissions('salon.manage')
  updateService(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonServiceDto,
  ) {
    return this.salon.updateService(ctx.tenantId, id, dto);
  }

  @Delete('services/:id')
  @RequirePermissions('salon.manage')
  deleteService(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.deleteService(ctx.tenantId, id);
  }

  // ── Staff ──────────────────────────────────────────────

  @Get('staff')
  @RequirePermissions('salon.read')
  listStaff(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listStaff(ctx.tenantId);
  }

  @Post('staff')
  @RequirePermissions('salon.manage')
  createStaff(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonStaffDto,
  ) {
    return this.salon.createStaff(ctx.tenantId, dto);
  }

  @Put('staff/:id')
  @RequirePermissions('salon.manage')
  updateStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonStaffDto,
  ) {
    return this.salon.updateStaff(ctx.tenantId, id, dto);
  }

  @Delete('staff/:id')
  @RequirePermissions('salon.manage')
  deleteStaff(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.deleteStaff(ctx.tenantId, id);
  }

  // ── Clients CMS ────────────────────────────────────────

  @Get('clients')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Customer CMS — list clients' })
  @ApiQuery({ name: 'search', required: false })
  listClients(
    @GetTenantContext() ctx: TenantContext,
    @Query('search') search?: string,
  ) {
    return this.salon.listClients(ctx.tenantId, search);
  }

  @Get('clients/:id')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Customer CMS — profile, visits, invoices, memberships' })
  getClient(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.getClient(ctx.tenantId, id);
  }

  @Post('clients')
  @RequirePermissions('salon.manage')
  createClient(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonClientDto,
  ) {
    return this.salon.createClient(ctx.tenantId, dto);
  }

  @Put('clients/:id')
  @RequirePermissions('salon.manage')
  updateClient(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonClientDto,
  ) {
    return this.salon.updateClient(ctx.tenantId, id, dto);
  }

  // ── Packages & memberships ─────────────────────────────

  @Get('packages')
  @RequirePermissions('salon.read')
  listPackages(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listPackages(ctx.tenantId);
  }

  @Post('packages')
  @RequirePermissions('salon.manage')
  createPackage(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonPackageDto,
  ) {
    return this.salon.createPackage(ctx.tenantId, dto);
  }

  @Put('packages/:id')
  @RequirePermissions('salon.manage')
  updatePackage(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonPackageDto,
  ) {
    return this.salon.updatePackage(ctx.tenantId, id, dto);
  }

  @Post('packages/:id/sell')
  @RequirePermissions('salon.billing')
  @ApiOperation({ summary: 'Sell package to client — creates membership + invoice' })
  sellPackage(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SellSalonPackageBodyDto,
  ) {
    return this.salon.sellPackage(ctx.tenantId, { ...dto, packageId: id });
  }

  @Get('staff/daily-stats')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Therapist daily board — services, revenue, commission, tips' })
  @ApiQuery({ name: 'date', required: false })
  staffDailyStats(
    @GetTenantContext() ctx: TenantContext,
    @Query('date') date?: string,
  ) {
    return this.salon.staffDailyStats(ctx.tenantId, date);
  }

  @Get('hrm/payroll/preview')
  @RequirePermissions('salon.read')
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  payrollPreview(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.salon.payrollPreview(ctx.tenantId, from, to);
  }

  @Post('hrm/payroll/runs')
  @RequirePermissions('salon.manage')
  createPayrollRun(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonPayrollPeriodDto,
  ) {
    return this.salon.createPayrollRun(ctx.tenantId, dto);
  }

  @Get('hrm/payroll/runs')
  @RequirePermissions('salon.read')
  listPayrollRuns(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listPayrollRuns(ctx.tenantId);
  }

  @Post('hrm/payroll/runs/:id/approve')
  @RequirePermissions('salon.manage')
  @HttpCode(HttpStatus.OK)
  approvePayroll(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.updatePayrollStatus(ctx.tenantId, id, 'APPROVED');
  }

  @Post('hrm/payroll/runs/:id/paid')
  @RequirePermissions('salon.manage')
  @HttpCode(HttpStatus.OK)
  markPayrollPaid(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.updatePayrollStatus(ctx.tenantId, id, 'PAID');
  }

  @Get('hrm/attendance')
  @RequirePermissions('salon.read')
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  listAttendance(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.salon.listAttendance(ctx.tenantId, from, to);
  }

  @Post('hrm/attendance')
  @RequirePermissions('salon.manage')
  markAttendance(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonAttendanceDto,
  ) {
    return this.salon.markAttendance(ctx.tenantId, dto);
  }

  @Get('accounting/gst/summary')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'GST summary — taxable, CGST/SGST/IGST, SAC breakdown' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  gstSummary(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.salon.gstSummary(ctx.tenantId, from, to);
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
    @Body() dto: InviteSalonAccountantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.team.inviteAccountant(ctx.tenantId, dto, user.id);
  }

  @Get('memberships')
  @RequirePermissions('salon.read')
  listMemberships(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listMemberships(ctx.tenantId);
  }

  @Post('memberships')
  @RequirePermissions('salon.manage')
  createMembership(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonMembershipDto,
  ) {
    return this.salon.createMembership(ctx.tenantId, dto);
  }

  @Get('clients/:id/memberships')
  @RequirePermissions('salon.read')
  listClientMemberships(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.listClientMemberships(ctx.tenantId, id);
  }

  // ── Rooms & visits ─────────────────────────────────────

  @Get('rooms')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Treatment rooms board (available / occupied / cleaning)' })
  listRooms(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listRooms(ctx.tenantId);
  }

  @Post('rooms')
  @RequirePermissions('salon.manage')
  createRoom(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonRoomDto,
  ) {
    return this.salon.createRoom(ctx.tenantId, dto);
  }

  @Put('rooms/:id')
  @RequirePermissions('salon.manage')
  updateRoom(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonRoomDto,
  ) {
    return this.salon.updateRoom(ctx.tenantId, id, dto);
  }

  @Post('rooms/:id/available')
  @RequirePermissions('salon.manage')
  @HttpCode(HttpStatus.OK)
  markRoomAvailable(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.markRoomAvailable(ctx.tenantId, id);
  }

  @Get('visits/active')
  @RequirePermissions('salon.read')
  listActiveVisits(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listActiveVisits(ctx.tenantId);
  }

  @Get('visits/:id')
  @RequirePermissions('salon.read')
  getVisit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.getVisit(ctx.tenantId, id);
  }

  @Post('visits')
  @RequirePermissions('salon.manage')
  @ApiOperation({ summary: 'Start client visit — opens room' })
  startVisit(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: StartSalonVisitDto,
  ) {
    return this.salon.startVisit(ctx.tenantId, dto);
  }

  @Post('visits/:id/services')
  @RequirePermissions('salon.manage')
  addVisitService(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddSalonVisitServiceDto,
  ) {
    return this.salon.addVisitService(ctx.tenantId, id, dto);
  }

  @Post('visits/:id/services/bulk')
  @RequirePermissions('salon.manage')
  bulkAddVisitServices(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BulkAddSalonVisitServicesDto,
  ) {
    return this.salon.bulkAddVisitServices(ctx.tenantId, id, dto);
  }

  @Post('visits/:id/services/:lineId/start')
  @RequirePermissions('salon.manage')
  @HttpCode(HttpStatus.OK)
  startVisitService(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
  ) {
    return this.salon.startVisitService(ctx.tenantId, id, lineId);
  }

  @Post('visits/:id/services/:lineId/end')
  @RequirePermissions('salon.manage')
  @HttpCode(HttpStatus.OK)
  endVisitService(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
  ) {
    return this.salon.endVisitService(ctx.tenantId, id, lineId);
  }

  @Post('visits/:id/close')
  @RequirePermissions('salon.manage')
  @HttpCode(HttpStatus.OK)
  closeVisit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.closeVisit(ctx.tenantId, id);
  }

  // ── Coupons ────────────────────────────────────────────

  @Get('coupons')
  @RequirePermissions('salon.read')
  listCoupons(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listCoupons(ctx.tenantId);
  }

  @Post('coupons')
  @RequirePermissions('salon.manage')
  createCoupon(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonCouponDto,
  ) {
    return this.salon.createCoupon(ctx.tenantId, dto);
  }

  @Put('coupons/:id')
  @RequirePermissions('salon.manage')
  updateCoupon(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonCouponDto,
  ) {
    return this.salon.updateCoupon(ctx.tenantId, id, dto);
  }

  @Post('coupons/validate')
  @RequirePermissions('salon.read')
  @HttpCode(HttpStatus.OK)
  validateCoupon(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: ValidateSalonCouponDto,
  ) {
    return this.salon.validateCoupon(ctx.tenantId, dto.code, dto.subtotal);
  }

  // ── Appointments ───────────────────────────────────────

  @Get('appointments')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Calendar / day board' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'staffId', required: false })
  @ApiQuery({ name: 'status', required: false })
  listAppointments(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('staffId') staffId?: string,
    @Query('status') status?: string,
  ) {
    return this.salon.listAppointments(ctx.tenantId, {
      from,
      to,
      staffId,
      status,
    });
  }

  @Post('appointments')
  @RequirePermissions('salon.manage')
  @ApiOperation({ summary: 'Book appointment (walk-in / phone / app)' })
  createAppointment(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: SalonAppointmentDto,
  ) {
    return this.salon.createAppointment(ctx.tenantId, dto);
  }

  @Put('appointments/:id/status')
  @RequirePermissions('salon.manage')
  updateAppointmentStatus(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalonAppointmentStatusDto,
  ) {
    return this.salon.updateAppointmentStatus(ctx.tenantId, id, dto);
  }

  // ── Billing ────────────────────────────────────────────

  @Get('invoices')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'List GST service invoices' })
  listInvoices(@GetTenantContext() ctx: TenantContext) {
    return this.salon.listInvoices(ctx.tenantId);
  }

  @Post('invoices')
  @RequirePermissions('salon.billing')
  @ApiOperation({
    summary: 'Create GST invoice (CGST+SGST or IGST)',
    description:
      'Walk-in / checkout billing for services. Calculates line tax from gstPercent. Ready for React Native POS.',
  })
  createInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateSalonInvoiceDto,
  ) {
    return this.salon.createInvoice(ctx.tenantId, dto);
  }

  @Get('invoices/:id')
  @RequirePermissions('salon.read')
  @ApiOperation({ summary: 'Get invoice detail for print / WhatsApp' })
  getInvoice(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salon.getInvoice(ctx.tenantId, id);
  }

  @Post('invoices/:id/send-whatsapp')
  @RequirePermissions('salon.billing')
  @ApiOperation({
    summary: 'Send invoice via WhatsApp Cloud API or return wa.me link',
    description:
      'Uses tenant WhatsApp settings (Phone Number ID + token). Falls back to wa.me deep link when API not configured.',
  })
  sendInvoiceWhatsApp(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendSalonInvoiceWhatsAppDto,
  ) {
    return this.salon.sendInvoiceWhatsApp(ctx.tenantId, id, dto);
  }
}
