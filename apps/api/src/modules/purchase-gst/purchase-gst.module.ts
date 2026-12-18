import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';
import { PurchaseGstController } from './purchase-gst.controller';
import { PurchaseGstService } from './purchase-gst.service';
import { PurchaseGstRegisterService } from './purchase-gst-register.service';
import { ProductGstConfigService } from './product-gst-config.service';

@Module({
  imports: [InventoryModule],
  controllers: [PurchaseGstController],
  providers: [PurchaseGstService, PurchaseGstRegisterService, ProductGstConfigService],
  exports: [PurchaseGstService, ProductGstConfigService],
})
export class PurchaseGstModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('purchase-gst');
  }
}
