import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'path';
import { loadRootEnv } from './load-env';
import { PrismaModule } from './common/prisma/prisma.module';
import { AuditModule } from './common/audit/audit.module';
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
import { PurchaseGstModule } from './modules/purchase-gst/purchase-gst.module';
import { HealthModule } from './modules/health/health.module';
import { HostRoutingModule } from './modules/host-routing/host-routing.module';
import { StorefrontModule } from './modules/storefront/storefront.module';
import { SalonModule } from './modules/salon/salon.module';
import { WorkspaceModule } from './modules/workspace/workspace.module';
import { CafeModule } from './modules/cafe/cafe.module';
import { ManufacturingModule } from './modules/manufacturing/manufacturing.module';
import { CashfreePosModule } from './modules/cashfree-pos/cashfree-pos.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';

loadRootEnv();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        resolve(process.cwd(), '.env'),
        resolve(process.cwd(), '../../.env'),
        resolve(__dirname, '../../../.env'),
      ],
    }),
    PrismaModule,
    AuditModule,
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
    PurchaseGstModule,
    HealthModule,
    HostRoutingModule,
    StorefrontModule,
    SalonModule,
    WorkspaceModule,
    CafeModule,
    ManufacturingModule,
    CashfreePosModule,
    KnowledgeModule,
    WhatsAppModule,
  ],
})
export class AppModule {}
