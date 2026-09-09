import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';
import { InventoryModule } from '../inventory/inventory.module';
import { PurchaseModule } from '../purchase/purchase.module';
import { BusinessPartnerModule } from '../partner/business-partner/business-partner.module';
import { ManufacturingController } from './manufacturing.controller';
import { ManufacturingService } from './manufacturing.service';
import { ManufacturingAccountingService } from './manufacturing-accounting.service';
import { ManufacturingProcurementService } from './manufacturing-procurement.service';
import { ManufacturingProcureV2Service } from './manufacturing-procure-v2.service';
import { ManufacturingTraceService } from './manufacturing-trace.service';
import { ManufacturingProcessingService } from './manufacturing-processing.service';
import { ManufacturingPartnerService } from './manufacturing-partner.service';
import { ManufacturingSalesService } from './manufacturing-sales.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import { ManufacturingFinanceService } from './manufacturing-finance.service';
import {
  ManufacturingExpenseService,
  ManufacturingHrmService,
  ManufacturingReportsService,
} from './manufacturing-ops.service';

@Module({
  imports: [AuthModule, InventoryModule, PurchaseModule, BusinessPartnerModule],
  controllers: [ManufacturingController],
  providers: [
    ManufacturingService,
    ManufacturingAccountingService,
    ManufacturingProcurementService,
    ManufacturingProcureV2Service,
    ManufacturingTraceService,
    ManufacturingProcessingService,
    ManufacturingPartnerService,
    ManufacturingSalesService,
    ManufacturingFinanceService,
    ManufacturingHrmService,
    ManufacturingExpenseService,
    ManufacturingReportsService,
    ManufacturingUploadService,
  ],
  exports: [ManufacturingService],
})
export class ManufacturingModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('manufacturing');
  }
}
