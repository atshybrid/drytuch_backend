import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './common/prisma/prisma.module';
import { GuardsModule } from './common/guards/guards.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantModule } from './modules/tenant/tenant.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { IndustryModule } from './modules/industry/industry.module';
import { MasterModule } from './modules/master/master.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { PartnerModule } from './modules/partner/partner.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { AiModule } from './modules/ai/ai.module';
import { SalesModule } from './modules/sales/sales.module';
import { PurchaseModule } from './modules/purchase/purchase.module';
import { HealthModule } from './modules/health/health.module';
import { StorefrontModule } from './modules/storefront/storefront.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    GuardsModule,
    AuthModule,
    TenantModule,
    RbacModule,
    SubscriptionModule,
    IndustryModule,
    MasterModule,
    CatalogModule,
    PartnerModule,
    InventoryModule,
    AiModule,
    SalesModule,
    PurchaseModule,
    HealthModule,
    StorefrontModule,
  ],
})
export class AppModule {}
