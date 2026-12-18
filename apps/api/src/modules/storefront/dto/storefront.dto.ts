import {
  IsString,
  IsEmail,
  IsArray,
  ValidateNested,
  IsInt,
  Min,
  Max,
  MinLength,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsEnum,
  IsUUID,
  Matches,
  IsDateString,
  IsObject,
  ValidateIf,
  IsIn,
  MaxLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { StoreBannerPlacement, StoreCouponType, StoreOrderStatus } from '@gumasta/database';
import { StorePaymentStatus } from '@prisma/client';

/** Empty string from HTML forms → undefined so @IsOptional skips other validators. */
const EmptyToUndef = () =>
  Transform(({ value }) => (value === '' || value === null ? undefined : value));

/** Empty string → null for clearable UUID fields. */
const EmptyToNull = () =>
  Transform(({ value }) => (value === '' || value === null ? null : value));

export class ProductListQueryDto {
  @ApiPropertyOptional({ example: 'dry-fruits' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: 'true' })
  @IsOptional()
  @IsString()
  featured?: string;

  @ApiPropertyOptional({ example: 'almond' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}

export class OrderItemDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreateStoreOrderDto {
  @ApiProperty({ example: 'Ravi Kumar' })
  @IsString()
  customerName!: string;

  @ApiProperty({ example: 'ravi@email.com' })
  @IsEmail()
  customerEmail!: string;

  @ApiProperty({ example: '9876543210' })
  @Matches(/^[6-9]\d{9}$/)
  customerPhone!: string;

  @ApiProperty()
  @IsString()
  shippingAddress!: string;

  @ApiProperty({ example: 'Hyderabad' })
  @IsString()
  shippingCity!: string;

  @ApiProperty({ example: 'Telangana' })
  @IsString()
  shippingState!: string;

  @ApiProperty({ example: '500034' })
  @Matches(/^\d{6}$/)
  shippingPincode!: string;

  @ApiProperty({ type: [OrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  @ApiPropertyOptional({ example: 'WELCOME10' })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ enum: ['ONLINE', 'COD'], default: 'ONLINE' })
  @IsOptional()
  @IsIn(['ONLINE', 'COD'])
  paymentMethod?: 'ONLINE' | 'COD';

  @ApiPropertyOptional({
    enum: ['STANDARD', 'SAME_DAY'],
    default: 'STANDARD',
    description: 'SAME_DAY = local rider today (prepaid only)',
  })
  @IsOptional()
  @IsIn(['STANDARD', 'SAME_DAY'])
  deliveryMethod?: 'STANDARD' | 'SAME_DAY';

  @ApiPropertyOptional({ example: 17.4035, description: 'Customer GPS latitude — exact same-day rider price' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  shippingLat?: number;

  @ApiPropertyOptional({ example: 78.3804, description: 'Customer GPS longitude' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  shippingLng?: number;

  @ApiPropertyOptional({ description: 'Meta _fbc cookie for CAPI deduplication' })
  @IsOptional()
  @IsString()
  metaFbc?: string;

  @ApiPropertyOptional({ description: 'Meta _fbp cookie for CAPI deduplication' })
  @IsOptional()
  @IsString()
  metaFbp?: string;

  @ApiPropertyOptional({ description: 'utm_source of the visit that led to the order' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmSource?: string;

  @ApiPropertyOptional({ description: 'utm_medium' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmMedium?: string;

  @ApiPropertyOptional({ description: 'utm_campaign' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  utmCampaign?: string;

  @ApiPropertyOptional({ description: 'utm_content' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  utmContent?: string;

  @ApiPropertyOptional({ description: 'utm_term' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  utmTerm?: string;

  @ApiPropertyOptional({ description: 'Google Ads click id' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  gclid?: string;

  @ApiPropertyOptional({ description: 'First page of the visit' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  landingPage?: string;

  @ApiPropertyOptional({ description: 'External referrer of the visit' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  referrer?: string;
}

export class TrackOrderQueryDto {
  @ApiProperty({ example: 'DT-M5X2K-AB3C' })
  @IsString()
  orderNumber!: string;

  @ApiProperty({ example: 'ravi@email.com' })
  @IsEmail()
  email!: string;
}

export class RazorpayCreateDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;

  @ApiPropertyOptional({ description: 'Cashfree hosted checkout return URL' })
  @IsOptional()
  @IsString()
  returnUrl?: string;
}

export class RazorpayVerifyDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;

  @ApiProperty()
  @IsString()
  razorpayOrderId!: string;

  @ApiProperty()
  @IsString()
  razorpayPaymentId!: string;

  @ApiProperty()
  @IsString()
  razorpaySignature!: string;
}

export class ShippingCalculateQueryDto {
  @ApiPropertyOptional({ example: '500034' })
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional({ enum: ['STANDARD', 'SAME_DAY'], description: 'Price the order for this delivery method' })
  @IsOptional()
  @IsIn(['STANDARD', 'SAME_DAY'])
  deliveryMethod?: 'STANDARD' | 'SAME_DAY';

  @ApiPropertyOptional({ description: 'Street address — enables live same-day price' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 17.4035, description: 'Customer GPS latitude — exact same-day rider price' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ example: 78.3804, description: 'Customer GPS longitude' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({ example: 'Telangana' })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiProperty({ example: 300 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  subtotal!: number;

  @ApiPropertyOptional({ example: 'WELCOME10' })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({
    description: 'Cart lines for parcel weight (live courier rate): productId:qty,productId:qty',
    example: '6f1c…:2,9a0b…:1',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  items?: string;
}

/** Parse "id:qty,id:qty" from the shipping query (bad rows are skipped). */
export function parseShippingItems(raw?: string): Array<{ productId: string; quantity: number }> {
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => part.split(':'))
    .map(([id, q]) => ({ productId: (id ?? '').trim(), quantity: Math.min(99, Math.max(1, parseInt(q ?? '1', 10) || 1)) }))
    .filter((r) => /^[0-9a-f-]{36}$/i.test(r.productId))
    .slice(0, 50);
}

export class ValidateCouponDto {
  @ApiProperty({ example: 'WELCOME10' })
  @IsString()
  code!: string;

  @ApiProperty({ example: 500 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  subtotal!: number;
}

export class ContactFormDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  message!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}

export class AdminLoginDto {
  @ApiProperty({ example: '9100100005' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiProperty({ example: '1005' })
  @Matches(/^\d{4,6}$/)
  mpin!: string;
}

export class AdminEmailLoginDto {
  @ApiProperty({ example: 'demo.drytuch@gumasta.demo' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Demo@123', minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;
}

/** AI copy for new/unsaved products (description + SEO). */
export class GenerateProductCopyDto {
  @ApiProperty({ example: 'Twin Sunflower Pot | Ready Piece' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit?: string;
}

export class AdminProductDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'Buy Premium Almonds Online | DryTuch' })
  @IsOptional()
  @IsString()
  metaTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaDescription?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  seoKeywords?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ description: 'Brand for Google Shopping / JSON-LD' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ description: 'GTIN / EAN / UPC for Google Shopping' })
  @IsOptional()
  @IsString()
  gtin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mpn?: string;

  @ApiPropertyOptional({ example: 'Food, Beverages & Tobacco > Food Items' })
  @IsOptional()
  @IsString()
  googleProductCategory?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  compareAt?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional({ example: 'g' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({ description: 'Length cm (package)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  lengthCm?: number;

  @ApiPropertyOptional({ description: 'Width cm' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  widthCm?: number;

  @ApiPropertyOptional({ description: 'Height cm' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  heightCm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  stock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({
    description: 'Product video URL (uploaded file or YouTube/Vimeo/direct MP4)',
  })
  @IsOptional()
  @IsString()
  video?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ description: 'Link to ERP tenant product' })
  @IsOptional()
  @IsUUID()
  tenantProductId?: string;

  @ApiPropertyOptional({ description: 'Link to ERP tenant product variant' })
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string;

  @ApiPropertyOptional({
    description:
      'Per-product made-to-order: enabled, kind, customerPhoto, sendMaterial, flowers',
  })
  @IsOptional()
  customOrderConfig?: Record<string, unknown> | null;

  @ApiPropertyOptional({ description: 'Supplier buy price (dropship margin)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPrice?: number;

  @ApiPropertyOptional({ enum: ['INVENTORY', 'DROPSHIP'] })
  @IsOptional()
  @IsIn(['INVENTORY', 'DROPSHIP'])
  fulfillmentType?: 'INVENTORY' | 'DROPSHIP';

  @ApiPropertyOptional({ description: 'Dropship supplier UUID' })
  @IsOptional()
  @EmptyToNull()
  @ValidateIf((_, v) => v != null)
  @IsUUID()
  supplierId?: string | null;
}

/** PATCH/PUT product — all fields optional (e.g. attach pack group id only). */
export class UpdateAdminProductDto extends PartialType(AdminProductDto) {}

export class BulkDeleteProductsDto {
  @ApiProperty({ type: [String], description: 'Store product UUIDs to delete' })
  @IsArray()
  @IsUUID('4', { each: true })
  ids!: string[];
}

export class AdminSupplierDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'Delhivery pickup location for this vendor' })
  @IsOptional()
  @EmptyToNull()
  @ValidateIf((_, v) => v != null)
  @IsUUID()
  pickupLocationId?: string | null;

  @ApiPropertyOptional({ description: 'Login mobile (defaults to phone)' })
  @IsOptional()
  @IsString()
  loginMobile?: string;

  @ApiPropertyOptional({ description: '4–6 digit PIN for supplier portal' })
  @IsOptional()
  @IsString()
  loginPin?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  notifyWhatsApp?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateAdminSupplierDto extends PartialType(AdminSupplierDto) {}

export class AdminCategoryDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional({ description: 'Parent category UUID for subcategory' })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaDescription?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  seoKeywords?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class AdminOrderStatusDto {
  @ApiProperty({ enum: StoreOrderStatus })
  @IsEnum(StoreOrderStatus)
  status!: StoreOrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  trackingUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Manual package weight kg (saved before ship)' })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  packageWeightKg?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  packageLengthCm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  packageWidthCm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  packageHeightCm?: number;
}

/** Manifest on Delhivery — optional box override at ship time (best practice). */
export class ShipDelhiveryDto {
  @ApiPropertyOptional({ description: 'Pickup warehouse UUID (default = tenant default)' })
  @IsOptional()
  @IsUUID()
  pickupLocationId?: string;

  @ApiPropertyOptional({ example: 0.5, description: 'Total package weight in kg' })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  weightKg?: number;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  lengthCm?: number;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  widthCm?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  heightCm?: number;

  @ApiPropertyOptional({ enum: ['Surface', 'Express'] })
  @IsOptional()
  @IsIn(['Surface', 'Express'])
  shippingMode?: 'Surface' | 'Express';
}

/** One shipping tier row. A class (not an inline type) so the validation pipe keeps its fields. */
export class ShippingTierDto {
  @ApiProperty({ example: 0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  min!: number;

  @ApiPropertyOptional({ example: 999.99, nullable: true, description: 'null = no upper limit' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  max?: number | null;

  @ApiProperty({ example: 'FULL', enum: ['FULL', 'PERCENT', 'FREE', 'FLAT'] })
  @IsString()
  @IsIn(['FULL', 'PERCENT', 'FREE', 'FLAT'])
  type!: string;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  value?: number | null;
}

export class UpdateStoreSettingsDto {
  @ApiPropertyOptional({ example: 'DryTuch Store' })
  @IsOptional()
  @IsString()
  storeName?: string;

  @ApiPropertyOptional({ example: 'drytuch' })
  @IsOptional()
  @Matches(/^[a-z0-9-]+$/)
  storeSlug?: string;

  @ApiPropertyOptional({ example: 'shop.drytuch.com' })
  @IsOptional()
  @IsString()
  customDomain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  faviconUrl?: string;

  @ApiPropertyOptional({ example: '#1B4332' })
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @EmptyToUndef()
  @IsEmail()
  supportEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supportPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 499 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  freeShippingMin?: number;

  @ApiPropertyOptional({ example: 49 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingFee?: number;

  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Razorpay Key ID (rzp_live_xxx / rzp_test_xxx)' })
  @IsOptional()
  @IsString()
  razorpayKeyId?: string;

  @ApiPropertyOptional({ description: 'Razorpay Key Secret' })
  @IsOptional()
  @IsString()
  razorpayKeySecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  razorpayWebhookSecret?: string;

  @ApiPropertyOptional({ enum: ['RAZORPAY', 'CASHFREE'] })
  @IsOptional()
  @IsIn(['RAZORPAY', 'CASHFREE'])
  paymentGateway?: 'RAZORPAY' | 'CASHFREE';

  @ApiPropertyOptional({ description: 'Cashfree PG App ID / Client ID' })
  @IsOptional()
  @IsString()
  cashfreeClientId?: string;

  @ApiPropertyOptional({ description: 'Cashfree PG secret key' })
  @IsOptional()
  @IsString()
  cashfreeClientSecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cashfreeWebhookSecret?: string;

  @ApiPropertyOptional({ description: 'Use Cashfree sandbox API (test keys)' })
  @IsOptional()
  @IsBoolean()
  cashfreeSandbox?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  codEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Extra charge when customer chooses COD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  codHandlingCharge?: number;

  @ApiPropertyOptional({ description: 'Discount when customer pays online' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  prepaidDiscount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaDescription?: string;

  @ApiPropertyOptional({ example: { instagram: 'https://instagram.com/drytuch' } })
  @IsOptional()
  @IsObject()
  socialLinks?: Record<string, string>;

  @ApiPropertyOptional({
    enum: ['PHYSICAL', 'ECOMMERCE', 'HYBRID'],
    description: 'PHYSICAL = shop only, ECOMMERCE = online only, HYBRID = both',
  })
  @IsOptional()
  @IsString()
  salesChannel?: string;

  @ApiPropertyOptional({
    description: 'Warehouse UUID for online orders (one warehouse keeps multi-branch simple)',
  })
  @IsOptional()
  @EmptyToNull()
  @ValidateIf((_, v) => v != null)
  @IsUUID()
  ecommerceWarehouseId?: string | null;

  @ApiPropertyOptional({ description: 'Brand name for Google Shopping / JSON-LD' })
  @IsOptional()
  @IsString()
  brandName?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  googleShoppingEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Google Merchant Center ID' })
  @IsOptional()
  @IsString()
  googleMerchantId?: string | null;

  @ApiPropertyOptional({ description: 'Google Search Console site verification content token' })
  @IsOptional()
  @IsString()
  googleSiteVerification?: string | null;

  @ApiPropertyOptional({ description: 'GA4 measurement ID e.g. G-XXXX' })
  @IsOptional()
  @IsString()
  googleAnalyticsId?: string | null;

  @ApiPropertyOptional({ description: 'Google Ads conversion tag ID e.g. AW-123456789' })
  @IsOptional()
  @IsString()
  googleAdsId?: string | null;

  @ApiPropertyOptional({ description: 'Google Ads Purchase conversion label' })
  @IsOptional()
  @IsString()
  googleAdsPurchaseLabel?: string | null;

  @ApiPropertyOptional({
    description:
      'Google OAuth Web Client ID for customer Gmail login (….apps.googleusercontent.com)',
  })
  @IsOptional()
  @IsString()
  googleClientId?: string | null;

  @ApiPropertyOptional({ description: 'Meta Pixel ID for Facebook / Instagram ads' })
  @IsOptional()
  @IsString()
  metaPixelId?: string | null;

  @ApiPropertyOptional({
    description: 'Meta Conversions API access token (Events Manager → Settings)',
  })
  @IsOptional()
  @IsString()
  metaAccessToken?: string | null;

  @ApiPropertyOptional({ description: 'Enable Meta catalog feed references in admin' })
  @IsOptional()
  @IsBoolean()
  metaCatalogEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Meta Commerce catalog ID (optional)' })
  @IsOptional()
  @IsString()
  metaCatalogId?: string | null;

  @ApiPropertyOptional({ description: 'Seller GSTIN for GSTR-1' })
  @IsOptional()
  @IsString()
  gstin?: string | null;

  @ApiPropertyOptional({
    description: 'Seller state for CGST+SGST vs IGST (e.g. Telangana)',
  })
  @IsOptional()
  @IsString()
  placeOfSupplyState?: string | null;

  @ApiPropertyOptional({
    description: 'Default GST % when order prices are GST-inclusive (0 = off)',
    example: 18,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultGstPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  delhiveryEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Tenant Delhivery API token (overrides global)' })
  @IsOptional()
  @IsString()
  delhiveryApiToken?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  delhiveryClientName?: string | null;

  @ApiPropertyOptional({ enum: ['STAGING', 'PRODUCTION'] })
  @IsOptional()
  @IsString()
  delhiveryMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  delhiveryWebhookSecret?: string | null;

  @ApiPropertyOptional({ description: 'Same-day local delivery config (see same-day.util.ts)' })
  @IsOptional()
  @IsObject()
  sameDayConfig?: Record<string, unknown> | null;

  @ApiPropertyOptional({ description: 'Borzo Business API token (masked on read)' })
  @IsOptional()
  @IsString()
  borzoApiToken?: string | null;

  @ApiPropertyOptional({ description: 'Borzo callback secret key (masked on read)' })
  @IsOptional()
  @IsString()
  borzoCallbackSecret?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  borzoSandbox?: boolean;

  @ApiPropertyOptional({ description: 'Auto-cancel unpaid checkout orders after N hours (0 = never)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(720)
  unpaidAutoCancelHours?: number;

  @ApiPropertyOptional({
    enum: ['EXCLUDED', 'INCLUDED', 'LIVE'],
    description:
      'EXCLUDED = flat fee at checkout; INCLUDED = free at checkout; LIVE = Delhivery rate by pincode and parcel weight',
  })
  @IsOptional()
  @IsString()
  shippingChargeMode?: string;

  @ApiPropertyOptional({
    description:
      'Tiered shipping: [{min,max,type:FULL|PERCENT|FREE|FLAT,value?}]. Example: below 500 full, 500-1000 50% off, 1000+ free',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShippingTierDto)
  shippingTiers?: ShippingTierDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Meta WhatsApp Phone Number ID' })
  @IsOptional()
  @IsString()
  whatsappPhoneNumberId?: string | null;

  @ApiPropertyOptional({ description: 'Meta WhatsApp Business Account ID' })
  @IsOptional()
  @IsString()
  whatsappBusinessAccountId?: string | null;

  @ApiPropertyOptional({ description: 'Tenant WhatsApp token (overrides global WHATSAPP_ACCESS_TOKEN)' })
  @IsOptional()
  @IsString()
  whatsappAccessToken?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappApiVersion?: string | null;

  @ApiPropertyOptional({ description: 'WhatsApp recovery when payment not completed' })
  @IsOptional()
  @IsBoolean()
  whatsappAbandonedEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Minutes before abandoned recovery message', example: 30 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  whatsappAbandonedDelayMinutes?: number;

  @ApiPropertyOptional({
    description: 'Made-to-order: bouquet builder, photo frames, flower prices, send address',
  })
  @IsOptional()
  customOrderConfig?: Record<string, unknown> | null;

  @ApiPropertyOptional({ description: 'Storefront theme id (web registry)', example: 'bloom-craft' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[a-z0-9-]*$/)
  themeKey?: string | null;

  @ApiPropertyOptional({ description: 'Business type for theme suggestions', example: 'flowers-gifts' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[a-z0-9-]*$/)
  businessType?: string | null;

  @ApiPropertyOptional({ description: 'Theme overrides (hero text/image, announcement, occasions)' })
  @IsOptional()
  @IsObject()
  themeConfig?: Record<string, unknown> | null;
}

export class InviteAccountantDto {
  @ApiProperty({ example: 'ca@firm.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  mobile!: string;

  @ApiProperty({ example: 'CaSecure@123' })
  @IsString()
  password!: string;

  @ApiProperty({ example: '1947' })
  @IsString()
  mpin!: string;

  @ApiProperty({ example: 'Ravi' })
  @IsString()
  firstName!: string;

  @ApiPropertyOptional({ example: 'Sharma' })
  @IsOptional()
  @IsString()
  lastName?: string;
}

export class AdminCouponDto {
  @ApiProperty({ example: 'WELCOME10' })
  @IsString()
  code!: string;

  @ApiProperty({ enum: StoreCouponType, example: 'PERCENT' })
  @IsEnum(StoreCouponType)
  type!: StoreCouponType;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0)
  value!: number;

  @ApiPropertyOptional({ example: 299 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmount?: number;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxDiscount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateCouponDto extends PartialType(AdminCouponDto) {}

export class AdminBannerDto {
  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subtitle?: string;

  @ApiProperty()
  @IsString()
  image!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkUrl?: string;

  @ApiPropertyOptional({ enum: StoreBannerPlacement })
  @IsOptional()
  @IsEnum(StoreBannerPlacement)
  placement?: StoreBannerPlacement;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class AdminProductReviewDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 'Priya S.' })
  @IsString()
  @MinLength(1)
  customerName!: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  body!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class PublishErpProductDto {
  @ApiProperty({ description: 'ERP tenant product id' })
  @IsUUID()
  tenantProductId!: string;

  @ApiPropertyOptional({ description: 'Specific variant; uses first active if omitted' })
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string;

  @ApiProperty({ description: 'Store category to publish into' })
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  compareAt?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class AdminOrdersQueryDto {
  @ApiPropertyOptional({ enum: StoreOrderStatus })
  @IsOptional()
  @IsEnum(StoreOrderStatus)
  status?: StoreOrderStatus;

  @ApiPropertyOptional({ enum: StorePaymentStatus })
  @IsOptional()
  @IsEnum(StorePaymentStatus)
  paymentStatus?: StorePaymentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}


export class AdminCancelOrderDto {
  @ApiPropertyOptional({ description: 'Refund money taken online via the payment gateway', default: true })
  @IsOptional()
  @IsBoolean()
  refundMoney?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class SameDayBookDto {
  @ApiPropertyOptional({ enum: ['BORZO', 'DELHIVERY_LOCAL', 'MANUAL'] })
  @IsOptional()
  @IsIn(['BORZO', 'DELHIVERY_LOCAL', 'MANUAL'])
  provider?: 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL';

  @ApiPropertyOptional({ description: 'Delhivery Direct order / booking ID (DELHIVERY_LOCAL)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  externalOrderId?: string;

  @ApiPropertyOptional({ description: 'Live tracking link shared by the courier app' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  trackingUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  riderName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  riderPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}
