import { Module } from '@nestjs/common';
import { GlobalProductController } from './global-product.controller';
import { GlobalProductService } from './global-product.service';
import { GlobalProductRepository } from './repositories/global-product.repository';
import { BrandModule } from '../../master/brand/brand.module';
import { CategoryModule } from '../../master/category/category.module';
import { GstModule } from '../../master/gst/gst.module';
import { HsnModule } from '../../master/hsn/hsn.module';
import { UomModule } from '../../master/uom/uom.module';

@Module({
  imports: [BrandModule, CategoryModule, GstModule, HsnModule, UomModule],
  controllers: [GlobalProductController],
  providers: [GlobalProductService, GlobalProductRepository],
  exports: [GlobalProductService, GlobalProductRepository],
})
export class GlobalProductModule {}
