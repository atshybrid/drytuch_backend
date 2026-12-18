import { Module } from '@nestjs/common';
import { BrandModule } from './brand/brand.module';
import { CategoryModule } from './category/category.module';
import { UomModule } from './uom/uom.module';
import { GstModule } from './gst/gst.module';
import { HsnModule } from './hsn/hsn.module';
import { SacModule } from './sac/sac.module';

@Module({
  imports: [BrandModule, CategoryModule, UomModule, GstModule, HsnModule, SacModule],
  exports: [BrandModule, CategoryModule, UomModule, GstModule, HsnModule, SacModule],
})
export class MasterModule {}
