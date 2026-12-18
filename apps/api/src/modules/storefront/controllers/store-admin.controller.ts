import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  HttpCode,
  HttpStatus,
  Req,
  Res,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public, RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';
import { AuthService } from '../../auth/auth.service';
import { TenantTeamService } from '../../auth/tenant-team.service';
import {
  AdminBannerDto,
  AdminProductReviewDto,
  AdminCategoryDto,
  AdminCouponDto,
  AdminEmailLoginDto,
  AdminLoginDto,
  AdminOrdersQueryDto,
  AdminOrderStatusDto,
  AdminProductDto,
  AdminSupplierDto,
  BulkDeleteProductsDto,
  UpdateAdminProductDto,
  UpdateAdminSupplierDto,
  PublishErpProductDto,
  UpdateCouponDto,
  UpdateStoreSettingsDto,
  GenerateProductCopyDto,
  InviteAccountantDto,
  ShipDelhiveryDto,
  AdminCancelOrderDto,
  SameDayBookDto,
} from '../dto/storefront.dto';
import { StoreSameDayService } from '../services/store-same-day.service';
import { StoreAdminService } from '../services/store-admin.service';
import { StoreBannersService } from '../services/store-banners.service';
import { StoreReviewsService } from '../services/store-reviews.service';
import { StoreCategoriesService } from '../services/store-categories.service';
import { StoreCouponsService } from '../services/store-coupons.service';
import { StoreOrdersService } from '../services/store-orders.service';
import { StoreProductsService } from '../services/store-products.service';
import { StoreSettingsService } from '../services/store-settings.service';
import { StoreSeoService } from '../services/store-seo.service';
import { StoreUploadService } from '../services/store-upload.service';
import { StoreAccountingService } from '../services/store-accounting.service';
import { StorefrontTenantService } from '../services/storefront-tenant.service';
import { StoreAdminScopeGuard } from '../guards/store-admin-scope.guard';
import { StoreDelhiveryService } from '../services/store-delhivery.service';
import { StorePaymentsService } from '../services/store-payments.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import { StoreSupplierService } from '../services/store-supplier.service';
import { StorePlatformService } from '../services/store-platform.service';
import { StoreAdminPushService } from '../services/store-admin-push.service';
import { StoreAdminDeskSnapshotService } from '../services/store-admin-desk-snapshot.service';
import { StoreStaffWhatsAppService } from '../services/store-staff-whatsapp.service';

@ApiTags('Ecommerce Admin')
@Controller('api/admin')
@ApiBearerAuth()
@UseGuards(StoreAdminScopeGuard)
export class StoreAdminController {
  constructor(
    private readonly auth: AuthService,
    private readonly products: StoreProductsService,
    private readonly categories: StoreCategoriesService,
    private readonly orders: StoreOrdersService,
    private readonly admin: StoreAdminService,
    private readonly settings: StoreSettingsService,
    private readonly coupons: StoreCouponsService,
    private readonly banners: StoreBannersService,
    private readonly reviews: StoreReviewsService,
    private readonly seo: StoreSeoService,
    private readonly uploads: StoreUploadService,
    private readonly accounting: StoreAccountingService,
    private readonly team: TenantTeamService,
    private readonly tenant: StorefrontTenantService,
    private readonly delhiverySvc: StoreDelhiveryService,
    private readonly payments: StorePaymentsService,
    private readonly whatsapp: WhatsAppService,
    private readonly suppliers: StoreSupplierService,
    private readonly adminPush: StoreAdminPushService,
    private readonly deskSnapshot: StoreAdminDeskSnapshotService,
    private readonly staffWhatsApp: StoreStaffWhatsAppService,
    private readonly platform: StorePlatformService,
    private readonly sameDay: StoreSameDayService,
  ) {}

  /** Never block login on the permission self-heal. */
  private async healOwnerPermissions(tenantId?: string | null) {
    await this.platform.syncTenantAdminPermissions(tenantId).catch(() => 0);
  }

  // ── Auth ──────────────────────────────────────────────

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Store admin login (mobile + MPIN)' })
  async login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    const result = await this.auth.loginWithMobile(dto, req.ip, req.headers['user-agent'], {
      industryCode: 'ECOMMERCE',
    });
    await this.healOwnerPermissions(result.user.tenantId);
    return {
      token: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      user: result.user,
    };
  }

  @Public()
  @Post('auth/login/email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Store admin login (email + password)' })
  async loginEmail(@Body() dto: AdminEmailLoginDto, @Req() req: Request) {
    const result = await this.auth.login(
      { email: dto.email, password: dto.password },
      req.ip,
      req.headers['user-agent'],
    );
    await this.healOwnerPermissions(result.user.tenantId);
    return {
      token: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      user: result.user,
    };
  }

  // ── Dashboard ─────────────────────────────────────────

  @Get('dashboard')
  @ApiOperation({ summary: 'Ecommerce admin dashboard stats' })
  dashboard() {
    return this.admin.dashboard();
  }

  @Get('marketing')
  @ApiOperation({ summary: 'Orders and revenue by traffic source and ad campaign' })
  marketing(@Query('days') days?: string) {
    return this.admin.marketing(Number(days) || 30);
  }

  @Get('desk-snapshot')
  @ApiOperation({
    summary: 'Role-based store desk cards (mobile + WhatsApp DESK)',
  })
  async deskSnapshotRoute(@Req() req: { user?: import('@gumasta/types').AuthenticatedUser }) {
    const tenantId = await this.tenant.getTenantId();
    return this.deskSnapshot.build(tenantId, req.user);
  }

  // ── Settings (domain, razorpay, shipping, branding) ───

  @Get('settings')
  @ApiOperation({ summary: 'Get store settings (secrets masked)' })
  getSettings() {
    return this.settings.getAdminSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update store settings / domain / Razorpay / shipping' })
  updateSettings(@Body() dto: UpdateStoreSettingsDto) {
    return this.settings.updateSettings(dto);
  }

  // ── Uploads ───────────────────────────────────────────

  @Post('uploads')
  @UseInterceptors(
    FilesInterceptor('files', 8, { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiOperation({ summary: 'Upload product images (multi, max 8)' })
  uploadImages(
    @UploadedFiles() files: Express.Multer.File[],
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
    return this.uploads.saveImages(files, base);
  }

  @Post('uploads/video')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload product video (MP4/WebM/MOV, max 50MB)' })
  uploadVideo(
    @UploadedFile() file: Express.Multer.File,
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
    return this.uploads.saveVideo(file, base);
  }

  // ── Products ──────────────────────────────────────────

  @Get('products')
  @ApiOperation({ summary: 'List store products (active by default)' })
  listProducts(@Query('includeInactive') includeInactive?: string) {
    return this.products.listAllAdmin(includeInactive === 'true');
  }

  @Post('products')
  @ApiOperation({ summary: 'Create storefront product' })
  createProduct(@Body() dto: AdminProductDto) {
    return this.admin.createProduct(dto);
  }

  @Put('products/:id')
  @ApiOperation({ summary: 'Update storefront product' })
  updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminProductDto,
  ) {
    return this.admin.updateProduct(id, dto);
  }

  @Post('products/bulk-delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete multiple storefront products' })
  bulkDeleteProducts(@Body() dto: BulkDeleteProductsDto) {
    return this.admin.bulkDeleteProducts(dto.ids);
  }

  @Delete('products/:id')
  @ApiOperation({ summary: 'Delete storefront product (hard if unused in orders)' })
  deleteProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deleteProduct(id);
  }

  @Post('products/generate-copy')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'AI-generate description + SEO for a new/unsaved product (no id needed)',
  })
  generateCopy(@Body() dto: GenerateProductCopyDto) {
    return this.seo.generateFromDraft(dto);
  }

  @Post('products/:id/generate-seo')
  @ApiOperation({
    summary: 'AI-generate SEO description, meta title/description, keywords (Gemini)',
  })
  generateSeo(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('apply') apply?: string,
  ) {
    return this.seo.generateForProduct(id, apply !== 'false');
  }

  @Post('products/generate-seo-bulk')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'AI-generate SEO/keywords for products missing meta (Digital Marketing)',
  })
  generateSeoBulk() {
    return this.seo.generateMissingProductSeo();
  }

  // ── ERP → Store publish ───────────────────────────────

  @Get('erp-products')
  @ApiOperation({ summary: 'List ERP tenant products available to publish' })
  listErpProducts(@Query('search') search?: string) {
    return this.admin.listErpProductsForPublish(search);
  }

  @Post('products/publish-from-erp')
  @ApiOperation({ summary: 'Publish ERP tenant product variant to storefront' })
  publishFromErp(@Body() dto: PublishErpProductDto) {
    return this.admin.publishFromErp(dto);
  }

  // ── Categories ────────────────────────────────────────

  @Get('categories')
  @ApiOperation({ summary: 'List all categories' })
  listCategories() {
    return this.categories.listAllAdmin();
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create category' })
  createCategory(@Body() dto: AdminCategoryDto) {
    return this.admin.createCategory(dto);
  }

  @Put('categories/:id')
  @ApiOperation({ summary: 'Update category' })
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminCategoryDto,
  ) {
    return this.admin.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  @ApiOperation({ summary: 'Deactivate category' })
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deactivateCategory(id);
  }

  @Post('categories/:id/generate-seo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'AI-generate category / subcategory SEO copy' })
  generateCategorySeo(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('apply') apply?: string,
  ) {
    return this.seo.generateForCategory(id, apply !== 'false');
  }

  // ── Orders ────────────────────────────────────────────

  @Get('orders')
  @ApiOperation({ summary: 'List orders (search + status + pagination)' })
  listOrders(@Query() query: AdminOrdersQueryDto) {
    return this.orders.listAdmin(query);
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Get order detail' })
  getOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getAdmin(id);
  }

  @Get('orders/:id/razorpay')
  @ApiOperation({ summary: 'Fetch live Razorpay payment status for order' })
  razorpayStatus(@Param('id', ParseUUIDPipe) id: string) {
    return this.payments.fetchRazorpayStatus(id);
  }

  @Delete('orders/:id')
  @ApiOperation({ summary: 'Delete a cancelled order that was never paid' })
  deleteOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.deleteUnpaidCancelled(id);
  }

  @Patch('orders/:id/status')
  @ApiOperation({ summary: 'Update order status / tracking' })
  updateOrderStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminOrderStatusDto,
  ) {
    return this.orders.updateStatus(id, dto);
  }

  @Post('orders/:id/collect-cod')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark COD cash balance collected on delivery' })
  collectCodBalance(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.collectCodBalance(id);
  }

  @Post('orders/:id/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel order: refund online payment via gateway (default), cancel AWB/rider, restore stock',
  })
  async refundOrder(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminCancelOrderDto = {}) {
    try {
      await this.delhiverySvc.cancelDelhiveryShipment(id);
    } catch {
      /* no AWB or Delhivery offline — still cancel */
    }
    try {
      const tenantId = await this.tenant.getTenantId();
      await this.sameDay.cancelBooking(tenantId, id);
    } catch {
      /* no rider booked */
    }
    return this.payments.cancelOrRefund(id, dto);
  }

  @Post('orders/:id/sync-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask the gateway if an unpaid order was paid; confirms it if so' })
  syncPayment(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.syncPayment(id);
  }

  @Post('orders/:id/mark-delivered')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark delivered (own rider / manual). COD balance counts as collected.' })
  markDelivered(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.markDeliveredAdmin(id);
  }

  @Post('orders/:id/same-day/book')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Book same-day rider (Borzo API or own rider)' })
  async bookSameDay(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SameDayBookDto) {
    const tenantId = await this.tenant.getTenantId();
    await this.sameDay.book(tenantId, id, dto);
    return this.orders.getAdmin(id);
  }

  @Post('orders/:id/same-day/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel the booked same-day rider (order stays open)' })
  async cancelSameDay(@Param('id', ParseUUIDPipe) id: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.sameDay.cancelBooking(tenantId, id);
    return this.orders.getAdmin(id);
  }

  @Post('orders/:id/same-day/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pull latest rider status from Borzo' })
  async refreshSameDay(@Param('id', ParseUUIDPipe) id: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.sameDay.refresh(tenantId, id);
    return this.orders.getAdmin(id);
  }

  // ── Coupons ───────────────────────────────────────────

  @Get('coupons')
  @ApiOperation({ summary: 'List coupons' })
  listCoupons() {
    return this.coupons.listAdmin();
  }

  @Post('coupons')
  @ApiOperation({ summary: 'Create coupon' })
  createCoupon(@Body() dto: AdminCouponDto) {
    return this.coupons.create(dto);
  }

  @Put('coupons/:id')
  @ApiOperation({ summary: 'Update coupon' })
  updateCoupon(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCouponDto,
  ) {
    return this.coupons.update(id, dto);
  }

  @Delete('coupons/:id')
  @ApiOperation({ summary: 'Delete coupon' })
  deleteCoupon(@Param('id', ParseUUIDPipe) id: string) {
    return this.coupons.remove(id);
  }

  // ── Banners ───────────────────────────────────────────

  @Get('banners')
  @ApiOperation({ summary: 'List banners' })
  listBanners() {
    return this.banners.listAdmin();
  }

  @Post('banners')
  @ApiOperation({ summary: 'Create banner' })
  createBanner(@Body() dto: AdminBannerDto) {
    return this.banners.create(dto);
  }

  @Put('banners/:id')
  @ApiOperation({ summary: 'Update banner' })
  updateBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminBannerDto,
  ) {
    return this.banners.update(id, dto);
  }

  @Delete('banners/:id')
  @ApiOperation({ summary: 'Delete banner' })
  deleteBanner(@Param('id', ParseUUIDPipe) id: string) {
    return this.banners.remove(id);
  }

  // ── Product reviews ───────────────────────────────────

  @Get('reviews')
  @ApiOperation({ summary: 'List product reviews (optional productId filter)' })
  listReviews(@Query('productId') productId?: string) {
    return this.reviews.listAdmin(productId);
  }

  @Post('reviews')
  @ApiOperation({ summary: 'Create product review' })
  createReview(@Body() dto: AdminProductReviewDto) {
    return this.reviews.create(dto);
  }

  @Put('reviews/:id')
  @ApiOperation({ summary: 'Update product review' })
  updateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminProductReviewDto,
  ) {
    return this.reviews.update(id, dto);
  }

  @Delete('reviews/:id')
  @ApiOperation({ summary: 'Delete product review' })
  deleteReview(@Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.remove(id);
  }

  // ── GST / GSTR-1 (CA portal) ──────────────────────────

  @Get('accounting/gstr1')
  @RequirePermissions('accounting.gstr1.read')
  @ApiOperation({ summary: 'GSTR-1 summary for store orders (JSON)' })
  gstr1(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accounting.gstr1Summary(from, to);
  }

  @Get('accounting/gstr1.csv')
  @RequirePermissions('accounting.gstr1.export')
  @ApiOperation({ summary: 'Download GSTR-1 CSV for store orders' })
  async gstr1Csv(
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.accounting.gstr1Csv(from, to);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.send(file.body);
  }

  // ── Team / CA invite ──────────────────────────────────

  @Get('team/accountants')
  @RequirePermissions('accounting.ca.manage')
  @ApiOperation({ summary: 'List CA / accountant users for this store' })
  async listAccountants() {
    const tenantId = await this.tenant.getTenantId();
    return this.team.listAccountants(tenantId);
  }

  @Post('team/accountants')
  @RequirePermissions('accounting.ca.manage')
  @ApiOperation({ summary: 'Invite CA login (ACCOUNTANT role)' })
  async inviteAccountant(
    @Body() dto: InviteAccountantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    const tenantId = await this.tenant.getTenantId();
    return this.team.inviteAccountant(tenantId, dto, user.id);
  }

  // ── Dropship suppliers ────────────────────────────────

  @Get('suppliers')
  @ApiOperation({ summary: 'List dropship suppliers' })
  listSuppliers() {
    return this.suppliers.listSuppliers();
  }

  @Post('suppliers')
  @ApiOperation({ summary: 'Add dropship supplier' })
  createSupplier(@Body() dto: AdminSupplierDto) {
    return this.suppliers.createSupplier(dto);
  }

  @Put('suppliers/:id')
  @ApiOperation({ summary: 'Update dropship supplier' })
  updateSupplier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminSupplierDto,
  ) {
    return this.suppliers.updateSupplier(id, dto);
  }

  @Delete('suppliers/:id')
  @ApiOperation({ summary: 'Remove supplier (products revert to inventory)' })
  deleteSupplier(@Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.deleteSupplier(id);
  }

  // ── Delhivery B2C ─────────────────────────────────────

  @Get('delhivery/config')
  @ApiOperation({ summary: 'Delhivery + shipping tier config (secrets masked)' })
  delhiveryConfig() {
    return this.delhiverySvc.getShippingConfig();
  }

  @Get('delhivery/serviceability')
  @ApiOperation({ summary: 'Check pincode serviceability' })
  delhiveryServiceability(@Query('pincode') pincode: string) {
    return this.delhiverySvc.checkServiceability(pincode);
  }

  @Get('delhivery/locations')
  @ApiOperation({ summary: 'List pickup / warehouse locations' })
  listLocations() {
    return this.delhiverySvc.listPickupLocations();
  }

  @Post('delhivery/locations')
  @ApiOperation({ summary: 'Add pickup location (optionally sync to Delhivery)' })
  createLocation(@Body() body: Record<string, unknown>) {
    return this.delhiverySvc.createPickupLocation({
      name: String(body.name ?? ''),
      phone: String(body.phone ?? ''),
      address: String(body.address ?? ''),
      city: String(body.city ?? ''),
      state: String(body.state ?? ''),
      pincode: String(body.pincode ?? ''),
      country: body.country != null ? String(body.country) : undefined,
      contactPerson:
        body.contactPerson != null ? String(body.contactPerson) : undefined,
      email: body.email != null ? String(body.email) : undefined,
      isDefault: Boolean(body.isDefault),
      syncToDelhivery: body.syncToDelhivery !== false,
      existingInDelhivery: Boolean(body.existingInDelhivery),
    });
  }

  @Post('delhivery/locations/sync')
  @ApiOperation({ summary: 'Import pickup warehouses from Delhivery API' })
  syncDelhiveryLocations() {
    return this.delhiverySvc.syncWarehousesFromDelhivery();
  }

  @Get('delhivery/verify')
  @ApiOperation({ summary: 'Verify Delhivery API token' })
  verifyDelhivery() {
    return this.delhiverySvc.verifyDelhiveryConnection();
  }

  @Put('delhivery/locations/:id')
  @ApiOperation({ summary: 'Update pickup location' })
  updateLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.delhiverySvc.updatePickupLocation(id, body as never);
  }

  @Post('delhivery/locations/:id/default')
  @ApiOperation({ summary: 'Set default pickup location' })
  setDefaultLocation(@Param('id', ParseUUIDPipe) id: string) {
    return this.delhiverySvc.setDefaultPickupLocation(id);
  }

  @Delete('delhivery/locations/:id')
  @ApiOperation({ summary: 'Delete pickup location' })
  deleteLocation(@Param('id', ParseUUIDPipe) id: string) {
    return this.delhiverySvc.deletePickupLocation(id);
  }

  @Get('orders/:id/shipment-estimate')
  @ApiOperation({
    summary: 'Estimate package weight/dimensions + pickup locations for Delhivery',
  })
  shipmentEstimate(@Param('id', ParseUUIDPipe) id: string) {
    return this.delhiverySvc.estimateShipment(id);
  }

  @Post('orders/:id/ship-delhivery')
  @ApiOperation({ summary: 'Manifest order on Delhivery (create AWB)' })
  shipDelhivery(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ShipDelhiveryDto,
  ) {
    return this.delhiverySvc.shipOrder(id, body ?? {});
  }

  @Post('orders/:id/delhivery-fulfill')
  @ApiOperation({
    summary:
      'Create Delhivery AWB + pickup request + refresh tracking (one-click fulfilment)',
  })
  fulfillDelhivery(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ShipDelhiveryDto,
  ) {
    return this.delhiverySvc.fulfillDelhiveryOrder(id, body ?? {});
  }

  @Get('orders/:id/shipping-label')
  @ApiOperation({ summary: 'Printable Delhivery packing slip / shipping label' })
  shippingLabel(@Param('id', ParseUUIDPipe) id: string) {
    return this.delhiverySvc.getShippingLabel(id);
  }

  @Post('orders/:id/delhivery-track')
  @ApiOperation({ summary: 'Refresh Delhivery tracking status for order' })
  refreshDelhiveryTrack(@Param('id', ParseUUIDPipe) id: string) {
    return this.delhiverySvc.refreshTracking(id);
  }

  @Post('orders/:id/delhivery-cancel')
  @ApiOperation({ summary: 'Cancel Delhivery shipment for order' })
  cancelDelhivery(@Param('id', ParseUUIDPipe) id: string) {
    return this.delhiverySvc.cancelDelhiveryShipment(id);
  }

  @Post('delhivery/pickup-request')
  @ApiOperation({ summary: 'Create Delhivery pickup request' })
  delhiveryPickup(@Body() body: { orderId?: string }) {
    return this.delhiverySvc.requestPickup(body?.orderId);
  }

  @Post('products/:id/generate-dimensions')
  @ApiOperation({ summary: 'AI estimate weight + L×W×H for courier packaging' })
  generateDimensions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('apply') apply?: string,
  ) {
    return this.seo.generateDimensions(id, apply !== 'false');
  }

  // ── WhatsApp Cloud API ────────────────────────────────

  @Get('whatsapp/templates')
  @ApiOperation({
    summary: 'WhatsApp template status (tenant or global WHATSAPP_* env)',
  })
  async whatsappTemplates() {
    const tenantId = await this.tenant.getTenantId();
    return this.whatsapp.getStatus('store', tenantId);
  }

  @Post('whatsapp/ensure-templates')
  @ApiOperation({
    summary: 'Create/request order WhatsApp templates if missing',
  })
  async ensureWhatsAppTemplates() {
    const tenantId = await this.tenant.getTenantId();
    return this.whatsapp.ensureTemplates('store', tenantId);
  }

  @Post('whatsapp/broadcast-pending-orders')
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'WhatsApp pending order list to all admin/ops/packer mobiles',
  })
  async broadcastPendingOrdersWhatsApp() {
    const tenantId = await this.tenant.getTenantId();
    return this.staffWhatsApp.broadcastPendingOrderList(tenantId);
  }

  @Get('push/vapid-public-key')
  @ApiOperation({ summary: 'Web Push VAPID public key for admin alerts' })
  pushVapidPublicKey() {
    return { publicKey: this.adminPush.getPublicKey() };
  }

  @Post('push/subscribe')
  @ApiOperation({ summary: 'Save admin Web Push subscription' })
  async pushSubscribe(
    @Body()
    body: { endpoint: string; keys: { p256dh: string; auth: string } },
    @Req() req: Request,
  ) {
    const tenantId = await this.tenant.getTenantId();
    return this.adminPush.saveSubscription(
      tenantId,
      body,
      req.headers['user-agent'],
    );
  }

  @Post('push/unsubscribe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove admin Web Push subscription' })
  pushUnsubscribe(@Body() body: { endpoint: string }) {
    return this.adminPush.removeSubscription(body.endpoint);
  }
}
