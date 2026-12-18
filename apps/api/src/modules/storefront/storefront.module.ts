import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ManufacturingModule } from '../manufacturing/manufacturing.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { StoreProductsController } from './controllers/store-products.controller';
import { StoreCategoriesController } from './controllers/store-categories.controller';
import { StoreOrdersController } from './controllers/store-orders.controller';
import { StorePaymentsController, StoreRazorpayPaymentsController, StoreCashfreePaymentsController } from './controllers/store-payments.controller';
import { RazorpayWebhookController } from './controllers/razorpay-webhook.controller';
import { StoreUtilityController } from './controllers/store-utility.controller';
import { StoreAdminController } from './controllers/store-admin.controller';
import {
  StoreV1CategoriesController,
  StoreV1ProductsController,
} from './controllers/store-v1.controllers';
import { StorefrontTenantService } from './services/storefront-tenant.service';
import { StoreProductsService } from './services/store-products.service';
import { StoreCategoriesService } from './services/store-categories.service';
import { StoreOrdersService } from './services/store-orders.service';
import { StorePaymentsService } from './services/store-payments.service';
import { RazorpayGlobalWebhookService } from './services/razorpay-global-webhook.service';
import { StoreAdminService } from './services/store-admin.service';
import { StoreSettingsService } from './services/store-settings.service';
import { StoreCouponsService } from './services/store-coupons.service';
import { StoreBannersService } from './services/store-banners.service';
import { StoreReviewsService } from './services/store-reviews.service';
import { MetaConversionsService } from './services/meta-conversions.service';
import { StorePlatformService } from './services/store-platform.service';
import { StoreSeoService } from './services/store-seo.service';
import { StoreUploadService } from './services/store-upload.service';
import { StoreCustomerAuthService } from './services/store-customer-auth.service';
import { StorePlatformController } from './controllers/store-platform.controller';
import { StoreCustomerAuthController } from './controllers/store-customer-auth.controller';
import { StoreGoogleFeedController } from './controllers/store-google-feed.controller';
import { StoreAccountingService } from './services/store-accounting.service';
import { StoreGoogleFeedService } from './services/store-google-feed.service';
import { StoreMetaFeedService } from './services/store-meta-feed.service';
import { StoreAdminScopeGuard } from './guards/store-admin-scope.guard';
import { DelhiveryClient } from './services/delhivery.client';
import { StoreDelhiveryService } from './services/store-delhivery.service';
import { StoreSupplierService } from './services/store-supplier.service';
import { StoreAbandonedOrdersService } from './services/store-abandoned-orders.service';
import { StoreOrderLifecycleService } from './services/store-order-lifecycle.service';
import { StoreSameDayService } from './services/store-same-day.service';
import { StoreAdminPushService } from './services/store-admin-push.service';
import { StoreSupplierPortalController } from './controllers/store-supplier.controller';
import { StoreSupplierGuard } from './guards/store-supplier.guard';
import { StoreCustomerGuard } from './guards/store-customer.guard';

import { StoreAdminDeskSnapshotService } from './services/store-admin-desk-snapshot.service';
import { WhatsAppEcomInboundService } from './services/whatsapp-ecom-inbound.service';
import { StoreOrderWhatsAppService } from './services/store-order-whatsapp.service';
import { StoreStaffWhatsAppService } from './services/store-staff-whatsapp.service';
import { StoreStaffPendingDigestService } from './services/store-staff-pending-digest.service';

@Module({
  imports: [AuthModule, WhatsAppModule, ManufacturingModule],
  exports: [WhatsAppEcomInboundService, StoreAdminDeskSnapshotService],
  controllers: [
    StoreProductsController,
    StoreCategoriesController,
    StoreOrdersController,
    StorePaymentsController,
    StoreRazorpayPaymentsController,
    StoreCashfreePaymentsController,
    RazorpayWebhookController,
    StoreUtilityController,
    StoreAdminController,
    StorePlatformController,
    StoreCustomerAuthController,
    StoreGoogleFeedController,
    StoreV1ProductsController,
    StoreV1CategoriesController,
    StoreSupplierPortalController,
  ],
  providers: [
    StorefrontTenantService,
    StoreProductsService,
    StoreCategoriesService,
    StoreOrdersService,
    StorePaymentsService,
    RazorpayGlobalWebhookService,
    StoreAdminService,
    StoreSettingsService,
    StoreCouponsService,
    StoreBannersService,
    StoreReviewsService,
    MetaConversionsService,
    StorePlatformService,
    StoreSeoService,
    StoreUploadService,
    StoreCustomerAuthService,
    StoreGoogleFeedService,
    StoreMetaFeedService,
    StoreAccountingService,
    StoreAdminScopeGuard,
    DelhiveryClient,
    StoreDelhiveryService,
    StoreSupplierService,
    StoreAbandonedOrdersService,
    StoreOrderLifecycleService,
    StoreSameDayService,
    StoreAdminPushService,
    StoreSupplierGuard,
    StoreCustomerGuard,
    StoreAdminDeskSnapshotService,
    WhatsAppEcomInboundService,
    StoreOrderWhatsAppService,
    StoreStaffWhatsAppService,
    StoreStaffPendingDigestService,
  ],
})
export class StorefrontModule {}
