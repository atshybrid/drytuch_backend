import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StoreProductsController } from './controllers/store-products.controller';
import { StoreCategoriesController } from './controllers/store-categories.controller';
import { StoreOrdersController } from './controllers/store-orders.controller';
import { StorePaymentsController } from './controllers/store-payments.controller';
import { StoreUtilityController } from './controllers/store-utility.controller';
import { StoreAdminController } from './controllers/store-admin.controller';
import { StoreV1CategoriesController, StoreV1ProductsController } from './controllers/store-v1.controllers';
import { StorefrontTenantService } from './services/storefront-tenant.service';
import { StoreProductsService } from './services/store-products.service';
import { StoreCategoriesService } from './services/store-categories.service';
import { StoreOrdersService } from './services/store-orders.service';
import { StorePaymentsService } from './services/store-payments.service';
import { StoreAdminService } from './services/store-admin.service';

@Module({
  imports: [AuthModule],
  controllers: [
    StoreProductsController,
    StoreCategoriesController,
    StoreOrdersController,
    StorePaymentsController,
    StoreUtilityController,
    StoreAdminController,
    StoreV1ProductsController,
    StoreV1CategoriesController,
  ],
  providers: [
    StorefrontTenantService,
    StoreProductsService,
    StoreCategoriesService,
    StoreOrdersService,
    StorePaymentsService,
    StoreAdminService,
  ],
})
export class StorefrontModule {}
