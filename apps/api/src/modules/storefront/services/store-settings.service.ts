import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { FREE_SHIPPING_MIN, SHIPPING_FEE } from '../storefront.constants';
import { UpdateStoreSettingsDto } from '../dto/storefront.dto';
import { maskSecret, normalizeMediaUrl, slugify } from '../utils/storefront.utils';
import { StorefrontTenantService } from './storefront-tenant.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import { DelhiveryClient } from './delhivery.client';
import { parseSameDayConfig, publicSameDay } from '../utils/same-day.util';

@Injectable()
export class StoreSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsAppService,
    private readonly delhivery: DelhiveryClient,
  ) {}

  async ensureDefaults(tenantId: string) {
    const existing = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    if (existing) return existing;

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessName: true, email: true, mobile: true },
    });

    const baseSlug = slugify(tenant?.businessName ?? 'store');
    let storeSlug = baseSlug || 'store';
    let n = 1;
    while (await this.prisma.storeSettings.findUnique({ where: { storeSlug } })) {
      storeSlug = `${baseSlug}-${n++}`;
    }

    return this.prisma.storeSettings.create({
      data: {
        tenantId,
        storeName: tenant?.businessName ?? 'My Store',
        storeSlug,
        supportEmail: tenant?.email,
        supportPhone: tenant?.mobile,
        freeShippingMin: FREE_SHIPPING_MIN,
        shippingFee: SHIPPING_FEE,
        currency: 'INR',
        isLive: true,
        razorpayKeyId: this.config.get<string>('RAZORPAY_KEY_ID') || null,
        razorpayKeySecret: this.config.get<string>('RAZORPAY_KEY_SECRET') || null,
        razorpayWebhookSecret: this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') || null,
      },
    });
  }

  async getPublicConfig() {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.ensureDefaults(tenantId);

    return {
      store: {
        name: settings.storeName,
        slug: settings.storeSlug,
        domain: settings.customDomain,
        logoUrl: normalizeMediaUrl(settings.logoUrl),
        faviconUrl: normalizeMediaUrl(settings.faviconUrl),
        primaryColor: settings.primaryColor,
        secondaryColor: settings.secondaryColor,
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
        address: settings.address,
        currency: settings.currency,
        freeShippingMin: Number(settings.freeShippingMin),
        shippingFee: Number(settings.shippingFee),
        codEnabled: settings.codEnabled,
        codHandlingCharge: Number(settings.codHandlingCharge ?? 50),
        prepaidDiscount: Number(settings.prepaidDiscount ?? 50),
        isLive: settings.isLive,
        metaTitle: settings.metaTitle ?? settings.storeName,
        metaDescription: settings.metaDescription,
        socialLinks: settings.socialLinks ?? {},
        razorpayKeyId: settings.razorpayKeyId,
        paymentGateway: settings.paymentGateway ?? 'RAZORPAY',
        cashfreeConfigured: Boolean(
          settings.cashfreeClientId &&
            (settings.cashfreeClientSecret ||
              this.config.get<string>('CASHFREE_CLIENT_SECRET')),
        ) || Boolean(
          this.config.get<string>('CASHFREE_CLIENT_ID') &&
            this.config.get<string>('CASHFREE_CLIENT_SECRET'),
        ),
        cashfreeSandbox: settings.cashfreeSandbox !== false,
        salesChannel: settings.salesChannel ?? 'HYBRID',
        ecommerceWarehouseId: settings.ecommerceWarehouseId,
        brandName: settings.brandName ?? settings.storeName,
        googleShoppingEnabled: settings.googleShoppingEnabled,
        googleMerchantId: settings.googleMerchantId,
        googleSiteVerification: settings.googleSiteVerification,
        googleAnalyticsId: settings.googleAnalyticsId,
        googleAdsId: settings.googleAdsId,
        googleAdsPurchaseLabel: settings.googleAdsPurchaseLabel,
        digitalMarketingEnabled: settings.digitalMarketingEnabled,
        metaCatalogEnabled: settings.metaCatalogEnabled,
        metaPixelId: settings.metaPixelId,
        metaCatalogId: settings.metaCatalogId,
        googleShoppingFeedUrl: `/api/feeds/google-shopping.xml?slug=${encodeURIComponent(settings.storeSlug)}`,
        metaCatalogFeedUrl: `/api/feeds/meta-catalog.csv?slug=${encodeURIComponent(settings.storeSlug)}`,
        googleAuthEnabled: Boolean(this.resolveGoogleClientId(settings.googleClientId)),
        googleClientId: this.resolveGoogleClientId(settings.googleClientId),
        customOrderConfig: settings.customOrderConfig ?? null,
        sameDay: publicSameDay(parseSameDayConfig(settings.sameDayConfig)),
        themeKey: settings.themeKey ?? null,
        businessType: settings.businessType ?? null,
        themeConfig: settings.themeConfig ?? null,
      },
    };
  }

  async getAdminSettings() {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.ensureDefaults(tenantId);

    return {
      settings: {
        ...settings,
        freeShippingMin: Number(settings.freeShippingMin),
        shippingFee: Number(settings.shippingFee),
        defaultGstPercent: Number(settings.defaultGstPercent ?? 0),
        razorpayKeySecret: maskSecret(settings.razorpayKeySecret),
        razorpayWebhookSecret: maskSecret(settings.razorpayWebhookSecret),
        metaAccessToken: maskSecret(settings.metaAccessToken),
        delhiveryApiToken: maskSecret(settings.delhiveryApiToken),
        delhiveryWebhookSecret: maskSecret(settings.delhiveryWebhookSecret),
        whatsappAccessToken: maskSecret(settings.whatsappAccessToken),
        sameDayConfig: parseSameDayConfig(settings.sameDayConfig),
        borzoApiToken: maskSecret(settings.borzoApiToken),
        borzoCallbackSecret: maskSecret(settings.borzoCallbackSecret),
        hasBorzoToken: Boolean(settings.borzoApiToken),
        hasDelhiveryToken: Boolean(
          settings.delhiveryApiToken ||
            this.config.get<string>('DELHIVERY_API_TOKEN'),
        ),
        hasGlobalDelhiveryToken: Boolean(
          this.config.get<string>('DELHIVERY_API_TOKEN'),
        ),
        hasWhatsAppToken: Boolean(
          settings.whatsappAccessToken ||
            this.config.get<string>('WHATSAPP_ACCESS_TOKEN'),
        ),
        hasGlobalWhatsApp: Boolean(
          this.config.get<string>('WHATSAPP_ACCESS_TOKEN') &&
            this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID'),
        ),
        shippingTiers: settings.shippingTiers ?? [
          { min: 0, max: 499.99, type: 'FULL' },
          { min: 500, max: 999.99, type: 'PERCENT', value: 50 },
          { min: 1000, max: null, type: 'FREE' },
        ],
        hasRazorpay: Boolean(
          (settings.razorpayKeyId || this.config.get<string>('RAZORPAY_KEY_ID')) &&
            (settings.razorpayKeySecret ||
              this.config.get<string>('RAZORPAY_KEY_SECRET')),
        ),
        hasRazorpayKeySecret: Boolean(
          settings.razorpayKeySecret || this.config.get<string>('RAZORPAY_KEY_SECRET'),
        ),
        hasRazorpayWebhookSecret: Boolean(
          settings.razorpayWebhookSecret ||
            this.config.get<string>('RAZORPAY_WEBHOOK_SECRET'),
        ),
        paymentGateway: settings.paymentGateway ?? 'RAZORPAY',
        cashfreeClientId: settings.cashfreeClientId,
        cashfreeClientSecret: maskSecret(settings.cashfreeClientSecret),
        cashfreeWebhookSecret: maskSecret(settings.cashfreeWebhookSecret),
        cashfreeSandbox: settings.cashfreeSandbox !== false,
        hasCashfree: Boolean(
          (settings.cashfreeClientId || this.config.get<string>('CASHFREE_CLIENT_ID')) &&
            (settings.cashfreeClientSecret ||
              this.config.get<string>('CASHFREE_CLIENT_SECRET')),
        ),
        hasCashfreeClientSecret: Boolean(
          settings.cashfreeClientSecret ||
            this.config.get<string>('CASHFREE_CLIENT_SECRET'),
        ),
        hasMetaAccessToken: Boolean(
          settings.metaAccessToken ||
            this.config.get<string>('META_CAPI_ACCESS_TOKEN'),
        ),
        hasGlobalMetaCapi: Boolean(this.config.get<string>('META_CAPI_ACCESS_TOKEN')),
        razorpayMode: (settings.razorpayKeyId || '').startsWith('rzp_live')
          ? 'live'
          : (settings.razorpayKeyId || '').startsWith('rzp_test')
            ? 'test'
            : null,
        googleAuthEnabled: Boolean(this.resolveGoogleClientId(settings.googleClientId)),
        hasEnvGoogleClientId: Boolean(this.envGoogleClientId()),
      },
    };
  }

  async updateSettings(dto: UpdateStoreSettingsDto) {
    const tenantId = await this.tenant.getTenantId();
    await this.ensureDefaults(tenantId);

    if (dto.storeSlug) {
      const clash = await this.prisma.storeSettings.findFirst({
        where: { storeSlug: dto.storeSlug, NOT: { tenantId } },
      });
      if (clash) throw new BadRequestException('Store slug already in use');
    }

    if (dto.customDomain) {
      const domain = dto.customDomain.toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      dto.customDomain = domain;
      const clash = await this.prisma.storeSettings.findFirst({
        where: { customDomain: domain, NOT: { tenantId } },
      });
      if (clash) throw new BadRequestException('Custom domain already in use');
    }

    const incomingToken =
      dto.delhiveryApiToken !== undefined &&
      dto.delhiveryApiToken != null &&
      !String(dto.delhiveryApiToken).includes('****')
        ? String(dto.delhiveryApiToken).trim() || null
        : undefined;

    let autoDelhiveryMode: 'PRODUCTION' | 'STAGING' | undefined;
    if (incomingToken) {
      const detected = await this.delhivery.detectMode(incomingToken);
      if (detected) autoDelhiveryMode = detected;
    }

    await this.prisma.storeSettings.update({
      where: { tenantId },
      data: {
        ...(dto.storeName != null ? { storeName: dto.storeName } : {}),
        ...(dto.storeSlug != null ? { storeSlug: dto.storeSlug } : {}),
        ...(dto.customDomain !== undefined ? { customDomain: dto.customDomain || null } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.faviconUrl !== undefined ? { faviconUrl: dto.faviconUrl } : {}),
        ...(dto.primaryColor !== undefined ? { primaryColor: dto.primaryColor } : {}),
        ...(dto.secondaryColor !== undefined ? { secondaryColor: dto.secondaryColor } : {}),
        ...(dto.supportEmail !== undefined ? { supportEmail: dto.supportEmail } : {}),
        ...(dto.supportPhone !== undefined ? { supportPhone: dto.supportPhone } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.freeShippingMin != null ? { freeShippingMin: dto.freeShippingMin } : {}),
        ...(dto.shippingFee != null ? { shippingFee: dto.shippingFee } : {}),
        ...(dto.currency != null ? { currency: dto.currency } : {}),
        ...(dto.razorpayKeyId !== undefined
          ? { razorpayKeyId: dto.razorpayKeyId.trim() || null }
          : {}),
        ...(dto.razorpayKeySecret !== undefined &&
        dto.razorpayKeySecret.trim() &&
        !dto.razorpayKeySecret.includes('****')
          ? { razorpayKeySecret: dto.razorpayKeySecret.trim() }
          : {}),
        ...(dto.razorpayWebhookSecret !== undefined &&
        dto.razorpayWebhookSecret.trim() &&
        !dto.razorpayWebhookSecret.includes('****')
          ? { razorpayWebhookSecret: dto.razorpayWebhookSecret.trim() }
          : {}),
        ...(dto.paymentGateway != null ? { paymentGateway: dto.paymentGateway } : {}),
        ...(dto.cashfreeClientId !== undefined
          ? { cashfreeClientId: dto.cashfreeClientId.trim() || null }
          : {}),
        ...(dto.cashfreeClientSecret !== undefined &&
        dto.cashfreeClientSecret.trim() &&
        !dto.cashfreeClientSecret.includes('****')
          ? { cashfreeClientSecret: dto.cashfreeClientSecret.trim() }
          : {}),
        ...(dto.cashfreeWebhookSecret !== undefined &&
        dto.cashfreeWebhookSecret.trim() &&
        !dto.cashfreeWebhookSecret.includes('****')
          ? { cashfreeWebhookSecret: dto.cashfreeWebhookSecret.trim() }
          : {}),
        ...(dto.cashfreeSandbox != null ? { cashfreeSandbox: dto.cashfreeSandbox } : {}),
        ...(dto.codEnabled != null ? { codEnabled: dto.codEnabled } : {}),
        ...(dto.codHandlingCharge != null
          ? { codHandlingCharge: dto.codHandlingCharge }
          : {}),
        ...(dto.prepaidDiscount != null ? { prepaidDiscount: dto.prepaidDiscount } : {}),
        ...(dto.isLive != null ? { isLive: dto.isLive } : {}),
        ...(dto.metaTitle !== undefined ? { metaTitle: dto.metaTitle } : {}),
        ...(dto.metaDescription !== undefined ? { metaDescription: dto.metaDescription } : {}),
        ...(dto.socialLinks !== undefined ? { socialLinks: dto.socialLinks } : {}),
        ...(dto.salesChannel != null ? { salesChannel: dto.salesChannel } : {}),
        ...(dto.ecommerceWarehouseId !== undefined
          ? { ecommerceWarehouseId: dto.ecommerceWarehouseId || null }
          : {}),
        ...(dto.brandName !== undefined ? { brandName: dto.brandName || null } : {}),
        ...(dto.googleShoppingEnabled != null
          ? { googleShoppingEnabled: dto.googleShoppingEnabled }
          : {}),
        ...(dto.googleMerchantId !== undefined
          ? { googleMerchantId: dto.googleMerchantId || null }
          : {}),
        ...(dto.googleSiteVerification !== undefined
          ? { googleSiteVerification: dto.googleSiteVerification || null }
          : {}),
        ...(dto.googleAnalyticsId !== undefined
          ? { googleAnalyticsId: dto.googleAnalyticsId || null }
          : {}),
        ...(dto.googleAdsId !== undefined
          ? { googleAdsId: dto.googleAdsId?.trim().toUpperCase() || null }
          : {}),
        ...(dto.googleAdsPurchaseLabel !== undefined
          ? { googleAdsPurchaseLabel: dto.googleAdsPurchaseLabel?.trim() || null }
          : {}),
        ...(dto.googleClientId !== undefined
          ? { googleClientId: dto.googleClientId?.trim() || null }
          : {}),
        ...(dto.metaPixelId !== undefined
          ? { metaPixelId: dto.metaPixelId || null }
          : {}),
        ...(dto.metaAccessToken !== undefined &&
        String(dto.metaAccessToken).trim() &&
        !String(dto.metaAccessToken).includes('****')
          ? { metaAccessToken: String(dto.metaAccessToken).trim() }
          : {}),
        ...(dto.metaCatalogEnabled != null
          ? { metaCatalogEnabled: dto.metaCatalogEnabled }
          : {}),
        ...(dto.metaCatalogId !== undefined
          ? { metaCatalogId: dto.metaCatalogId || null }
          : {}),
        ...(dto.gstin !== undefined
          ? { gstin: dto.gstin ? dto.gstin.toUpperCase().trim() : null }
          : {}),
        ...(dto.placeOfSupplyState !== undefined
          ? { placeOfSupplyState: dto.placeOfSupplyState || null }
          : {}),
        ...(dto.defaultGstPercent != null
          ? { defaultGstPercent: dto.defaultGstPercent }
          : {}),
        ...(dto.delhiveryEnabled != null
          ? { delhiveryEnabled: dto.delhiveryEnabled }
          : {}),
        ...(incomingToken !== undefined
          ? { delhiveryApiToken: incomingToken }
          : {}),
        ...(dto.delhiveryClientName !== undefined
          ? { delhiveryClientName: dto.delhiveryClientName || null }
          : {}),
        ...(autoDelhiveryMode
          ? { delhiveryMode: autoDelhiveryMode }
          : dto.delhiveryMode != null
            ? {
                delhiveryMode:
                  String(dto.delhiveryMode).toUpperCase() === 'PRODUCTION'
                    ? 'PRODUCTION'
                    : 'STAGING',
              }
            : {}),
        ...(dto.delhiveryWebhookSecret !== undefined &&
        dto.delhiveryWebhookSecret != null &&
        !String(dto.delhiveryWebhookSecret).includes('****')
          ? {
              delhiveryWebhookSecret:
                String(dto.delhiveryWebhookSecret).trim() || null,
            }
          : {}),
        ...(dto.sameDayConfig !== undefined
          ? {
              sameDayConfig: dto.sameDayConfig
                ? (parseSameDayConfig(dto.sameDayConfig) as unknown as Prisma.InputJsonValue)
                : Prisma.DbNull,
            }
          : {}),
        ...(dto.borzoApiToken !== undefined &&
        dto.borzoApiToken != null &&
        !String(dto.borzoApiToken).includes('****')
          ? { borzoApiToken: String(dto.borzoApiToken).trim() || null }
          : {}),
        ...(dto.borzoCallbackSecret !== undefined &&
        dto.borzoCallbackSecret != null &&
        !String(dto.borzoCallbackSecret).includes('****')
          ? { borzoCallbackSecret: String(dto.borzoCallbackSecret).trim() || null }
          : {}),
        ...(dto.borzoSandbox != null ? { borzoSandbox: dto.borzoSandbox } : {}),
        ...(dto.unpaidAutoCancelHours != null
          ? { unpaidAutoCancelHours: dto.unpaidAutoCancelHours }
          : {}),
        ...(dto.shippingChargeMode != null
          ? {
              // LIVE = Delhivery rate by pincode + parcel weight; anything unknown is a flat fee.
              shippingChargeMode: ['INCLUDED', 'LIVE'].includes(
                String(dto.shippingChargeMode).toUpperCase(),
              )
                ? String(dto.shippingChargeMode).toUpperCase()
                : 'EXCLUDED',
            }
          : {}),
        ...(dto.shippingTiers !== undefined
          ? {
              shippingTiers: dto.shippingTiers.map((t) => ({
                min: t.min,
                max: t.max ?? null,
                type: t.type,
                ...(t.value != null ? { value: t.value } : {}),
              })),
            }
          : {}),
        ...(dto.whatsappEnabled != null
          ? { whatsappEnabled: dto.whatsappEnabled }
          : {}),
        ...(dto.whatsappPhoneNumberId !== undefined
          ? {
              whatsappPhoneNumberId:
                dto.whatsappPhoneNumberId?.trim() || null,
            }
          : {}),
        ...(dto.whatsappBusinessAccountId !== undefined
          ? {
              whatsappBusinessAccountId:
                dto.whatsappBusinessAccountId?.trim() || null,
            }
          : {}),
        ...(dto.whatsappAccessToken !== undefined &&
        dto.whatsappAccessToken != null &&
        !String(dto.whatsappAccessToken).includes('****')
          ? {
              whatsappAccessToken:
                String(dto.whatsappAccessToken).trim() || null,
            }
          : {}),
        ...(dto.whatsappApiVersion !== undefined
          ? { whatsappApiVersion: dto.whatsappApiVersion || 'v21.0' }
          : {}),
        ...(dto.whatsappAbandonedEnabled != null
          ? { whatsappAbandonedEnabled: dto.whatsappAbandonedEnabled }
          : {}),
        ...(dto.whatsappAbandonedDelayMinutes != null
          ? { whatsappAbandonedDelayMinutes: dto.whatsappAbandonedDelayMinutes }
          : {}),
        ...(dto.customOrderConfig !== undefined
          ? {
              customOrderConfig:
                dto.customOrderConfig === null
                  ? Prisma.DbNull
                  : (dto.customOrderConfig as Prisma.InputJsonValue),
            }
          : {}),
        ...(dto.themeKey !== undefined ? { themeKey: dto.themeKey?.trim() || null } : {}),
        ...(dto.businessType !== undefined
          ? { businessType: dto.businessType?.trim() || null }
          : {}),
        ...(dto.themeConfig !== undefined
          ? {
              themeConfig:
                dto.themeConfig === null
                  ? Prisma.DbNull
                  : (dto.themeConfig as Prisma.InputJsonValue),
            }
          : {}),
      },
    });

    void this.whatsapp.ensureTemplates('store', tenantId).catch(() => undefined);

    const result = await this.getAdminSettings();
    if (autoDelhiveryMode) {
      return {
        ...result,
        delhiveryModeAutoSet: autoDelhiveryMode,
        message: `Delhivery token saved. Mode auto-set to ${autoDelhiveryMode}.`,
      };
    }
    return result;
  }

  async getShippingRules() {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.ensureDefaults(tenantId);
    return {
      freeShippingMin: Number(settings.freeShippingMin),
      shippingFee: Number(settings.shippingFee),
      currency: settings.currency,
      codEnabled: settings.codEnabled,
    };
  }

  async getRazorpayCredentials() {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.ensureDefaults(tenantId);

    const keyId = (
      settings.razorpayKeyId ||
      this.config.get<string>('RAZORPAY_KEY_ID', '') ||
      ''
    ).trim();
    const keySecret = (
      settings.razorpayKeySecret ||
      this.config.get<string>('RAZORPAY_KEY_SECRET', '') ||
      ''
    ).trim();
    const webhookSecret = (
      settings.razorpayWebhookSecret ||
      this.config.get<string>('RAZORPAY_WEBHOOK_SECRET', '') ||
      ''
    ).trim();

    return { keyId, keySecret, webhookSecret };
  }

  async getCashfreeCredentials() {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.ensureDefaults(tenantId);

    const clientId = (
      settings.cashfreeClientId ||
      this.config.get<string>('CASHFREE_CLIENT_ID', '') ||
      ''
    ).trim();
    const clientSecret = (
      settings.cashfreeClientSecret ||
      this.config.get<string>('CASHFREE_CLIENT_SECRET', '') ||
      ''
    ).trim();
    const webhookSecret = (
      settings.cashfreeWebhookSecret ||
      settings.cashfreeClientSecret ||
      this.config.get<string>('CASHFREE_WEBHOOK_SECRET', '') ||
      this.config.get<string>('CASHFREE_CLIENT_SECRET', '') ||
      ''
    ).trim();
    const sandbox =
      settings.cashfreeSandbox !== false &&
      this.config.get<string>('CASHFREE_SANDBOX', 'true') !== 'false';

    return { clientId, clientSecret, webhookSecret, sandbox };
  }

  async getCashfreeCredentialsForTenant(tenantId: string) {
    const settings = await this.prisma.storeSettings.findUnique({ where: { tenantId } });
    const clientId = (settings?.cashfreeClientId || this.config.get<string>('CASHFREE_CLIENT_ID', '') || '').trim();
    const clientSecret = (
      settings?.cashfreeClientSecret ||
      this.config.get<string>('CASHFREE_CLIENT_SECRET', '') ||
      ''
    ).trim();
    const webhookSecret = (
      settings?.cashfreeWebhookSecret ||
      settings?.cashfreeClientSecret ||
      this.config.get<string>('CASHFREE_WEBHOOK_SECRET', '') ||
      this.config.get<string>('CASHFREE_CLIENT_SECRET', '') ||
      ''
    ).trim();
    const sandbox =
      settings?.cashfreeSandbox !== false &&
      this.config.get<string>('CASHFREE_SANDBOX', 'true') !== 'false';
    return { clientId, clientSecret, webhookSecret, sandbox };
  }

  /** Active checkout gateway — falls back to Razorpay if Cashfree keys missing. */
  async resolveCheckoutGateway(): Promise<'RAZORPAY' | 'CASHFREE'> {
    const tenantId = await this.tenant.getTenantId();
    const settings = await this.ensureDefaults(tenantId);
    const preferred = (settings.paymentGateway || 'RAZORPAY').toUpperCase();
    if (preferred === 'CASHFREE') {
      const { clientId, clientSecret } = await this.getCashfreeCredentials();
      if (clientId && clientSecret) return 'CASHFREE';
    }
    return 'RAZORPAY';
  }

  private envGoogleClientId(): string {
    return (
      this.config.get<string>('NEXT_PUBLIC_GOOGLE_CLIENT_ID') ||
      this.config.get<string>('GOOGLE_CLIENT_ID') ||
      ''
    )
      .split(',')
      .map((s) => s.trim())
      .find(Boolean) || '';
  }

  /** Store setting first, then global env fallback. */
  private resolveGoogleClientId(stored: string | null | undefined): string | null {
    const fromStore = stored?.trim() || '';
    return fromStore || this.envGoogleClientId() || null;
  }
}

