import { Body, Controller, Get, Headers, HttpCode, Post, Query, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { Public } from '../../../common/decorators/auth.decorator';
import {
  ContactFormDto,
  ShippingCalculateQueryDto,
  parseShippingItems,
  ValidateCouponDto,
} from '../dto/storefront.dto';
import { StoreBannersService } from '../services/store-banners.service';
import { StoreCouponsService } from '../services/store-coupons.service';
import { StoreSettingsService } from '../services/store-settings.service';
import { StoreDelhiveryService } from '../services/store-delhivery.service';
import { computeOrderGst } from '../services/store-accounting.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorefrontTenantService } from '../services/storefront-tenant.service';
import { StoreUploadService } from '../services/store-upload.service';
import { StoreSameDayService } from '../services/store-same-day.service';
import {
  computeCodPrepayRequired,
  computePaymentAdjustedTotal,
} from '../utils/storefront.utils';

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api')
export class StoreUtilityController {
  constructor(
    private readonly settings: StoreSettingsService,
    private readonly coupons: StoreCouponsService,
    private readonly banners: StoreBannersService,
    private readonly delhivery: StoreDelhiveryService,
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly uploads: StoreUploadService,
    private readonly sameDay: StoreSameDayService,
  ) {}

  @Get('health')
  @ApiOperation({ summary: 'Storefront health check' })
  health() {
    return {
      status: 'ok',
      service: 'ecommerce-store',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('store/config')
  @ApiOperation({
    summary: 'Public store config for website (branding, shipping, razorpay key id)',
  })
  storeConfig() {
    return this.settings.getPublicConfig();
  }

  @Get('banners')
  @ApiOperation({ summary: 'Active storefront banners' })
  bannersList(@Query('placement') placement?: string) {
    return this.banners.listPublic(placement);
  }

  @Get('shipping/calculate')
  @ApiOperation({
    summary: 'Calculate shipping (tiered rules + optional Delhivery serviceability)',
  })
  async shipping(@Query() query: ShippingCalculateQueryDto) {
    const originalSubtotal = Number(query.subtotal);
    let merchandise = originalSubtotal;
    let discountAmount = 0;
    let coupon: { code: string; discountAmount: number } | null = null;

    if (query.couponCode?.trim()) {
      const validated = await this.coupons.validate(
        query.couponCode,
        originalSubtotal,
      );
      discountAmount = validated.discountAmount;
      coupon = { code: validated.code, discountAmount };
      merchandise = Math.max(0, originalSubtotal - discountAmount);
    }

    const standardQuote = await this.delhivery.calculateShipping({
      subtotal: merchandise,
      pincode: query.pincode,
      items: parseShippingItems(query.items),
    });

    const tenantId = await this.tenant.getTenantId();
    const cartItems = parseShippingItems(query.items);
    const dropshipCount = cartItems.length
      ? await this.prisma.storeProduct.count({
          where: { tenantId, id: { in: cartItems.map((i) => i.productId) }, fulfillmentType: 'DROPSHIP' },
        })
      : 0;
    const sameDay = await this.sameDay.quote(tenantId, {
      pincode: query.pincode,
      merchandise,
      address: query.address,
      city: query.city,
      hasDropship: dropshipCount > 0,
      lat: query.lat,
      lng: query.lng,
    });
    const useSameDay = query.deliveryMethod === 'SAME_DAY' && sameDay.available && sameDay.fee != null;
    const quote = useSameDay
      ? { ...standardQuote, fee: sameDay.fee as number, baseFee: sameDay.fee as number, discountAmount: 0, ruleApplied: null }
      : standardQuote;
    const store = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    const orderTotal = merchandise + quote.fee;
    const codHandlingCharge = Number(store?.codHandlingCharge ?? 50);
    const prepaidDiscount = Number(store?.prepaidDiscount ?? 50);
    const onlineAdj = computePaymentAdjustedTotal(
      orderTotal,
      'ONLINE',
      codHandlingCharge,
      prepaidDiscount,
    );
    const codAdj = computePaymentAdjustedTotal(
      orderTotal,
      'COD',
      codHandlingCharge,
      prepaidDiscount,
    );
    const codPrepayRequired = computeCodPrepayRequired(quote.fee, codAdj.total);
    const codAllowed = Boolean(store?.codEnabled) && !useSameDay;
    const gstPercent = Number(store?.defaultGstPercent ?? 0);
    const gst =
      gstPercent > 0
        ? computeOrderGst({
            total: orderTotal,
            shippingState: query.state || '',
            placeOfSupplyState: store?.placeOfSupplyState ?? null,
            defaultGstPercent: gstPercent,
          })
        : null;

    return {
      pincode: query.pincode ?? null,
      subtotal: originalSubtotal,
      merchandiseSubtotal: merchandise,
      discountAmount,
      coupon,
      shippingFee: quote.fee,
      shippingBaseFee: quote.baseFee,
      shippingDiscount: quote.discountAmount,
      shippingChargeMode: quote.chargeMode,
      rateSource: quote.rateSource,
      courierZone: quote.liveRate?.zone ?? null,
      parcelWeightKg: quote.liveRate?.weightKg ?? null,
      ruleApplied: quote.ruleApplied,
      serviceability: quote.serviceability,
      freeShippingMin: Number(store?.freeShippingMin ?? 499),
      flatFee: quote.baseFee,
      delhiveryEnabled: quote.delhiveryEnabled,
      codHandlingCharge,
      prepaidDiscount,
      total: orderTotal,
      deliveryMethod: useSameDay ? 'SAME_DAY' : 'STANDARD',
      deliveryOptions: {
        standard: {
          method: 'STANDARD',
          available: true,
          fee: standardQuote.fee,
          codAllowed: Boolean(store?.codEnabled),
        },
        sameDay,
      },
      codAllowed,
      paymentTotals: {
        online: onlineAdj.total,
        cod: codAdj.total,
        onlineDiscount: onlineAdj.prepaidDiscountAmount,
        codSurcharge: codAdj.codSurcharge,
        codPrepayRequired,
        codBalanceAfterPrepay: Math.max(0, Math.round((codAdj.total - codPrepayRequired) * 100) / 100),
      },
      gst: gst
        ? {
            percent: gst.gstPercent,
            taxableAmount: gst.taxableAmount,
            cgstAmount: gst.cgstAmount,
            sgstAmount: gst.sgstAmount,
            igstAmount: gst.igstAmount,
            gstAmount: gst.cgstAmount + gst.sgstAmount + gst.igstAmount,
            inclusive: true,
          }
        : null,
    };
  }

  @Get('shipping/serviceability')
  @ApiOperation({ summary: 'Check Delhivery pincode serviceability' })
  serviceability(@Query('pincode') pincode: string) {
    return this.delhivery.checkServiceability(pincode);
  }

  @Post('webhooks/borzo')
  @HttpCode(200)
  @ApiOperation({ summary: 'Borzo same-day courier status callback (X-DV-Signature)' })
  borzoWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-dv-signature') signature?: string,
  ) {
    const raw = req.rawBody?.toString('utf8') ?? JSON.stringify(req.body ?? {});
    return this.sameDay.handleBorzoCallback(raw, signature);
  }

  @Post('webhooks/delhivery')
  @ApiOperation({ summary: 'Delhivery shipment status webhook' })
  delhiveryWebhook(
    @Body() body: Record<string, unknown>,
    @Headers('x-delhivery-secret') secret?: string,
    @Headers('x-webhook-secret') secret2?: string,
  ) {
    return this.delhivery.handleWebhook(body, secret || secret2);
  }

  @Post('coupons/validate')
  @ApiOperation({ summary: 'Validate coupon code against cart subtotal' })
  validateCoupon(@Body() dto: ValidateCouponDto) {
    return this.coupons.validate(dto.code, dto.subtotal);
  }

  @Post('contact')
  @ApiOperation({ summary: 'Contact form submit' })
  contact(@Body() dto: ContactFormDto) {
    return {
      message: 'Thank you — we will contact you soon',
      received: { name: dto.name, email: dto.email, phone: dto.phone ?? null },
    };
  }

  @Post('custom-upload')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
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
  @ApiOperation({ summary: 'Customer photo upload for custom orders (single image)' })
  async customUpload(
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
    const { urls } = await this.uploads.saveImages([file], base);
    return { url: urls[0] };
  }
}
