import { Module } from '@nestjs/common';
import { TenantProductController } from './tenant-product.controller';
import { TenantProductService } from './tenant-product.service';
import { TenantProductRepository } from './repositories/tenant-product.repository';
import { MasterModule } from '../../master/master.module';

@Module({
  imports: [MasterModule],
  controllers: [TenantProductController],
  providers: [TenantProductService, TenantProductRepository],
  exports: [TenantProductService, TenantProductRepository],
})
export class TenantProductModule {}
