import { Module } from '@nestjs/common';
import { BrandModule } from './brand/brand.module';
import { CategoryModule } from './category/category.module';
import { UomModule } from './uom/uom.module';
import { GstModule } from './gst/gst.module';
import { HsnModule } from './hsn/hsn.module';

@Module({
  imports: [BrandModule, CategoryModule, UomModule, GstModule, HsnModule],
  exports: [BrandModule, CategoryModule, UomModule, GstModule, HsnModule],
})
export class MasterModule {}
