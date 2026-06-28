import { Module } from '@nestjs/common';
import { HsnController } from './hsn.controller';
import { HsnService } from './hsn.service';
import { HsnRepository } from './repositories/hsn.repository';
import { GstModule } from '../gst/gst.module';

@Module({
  imports: [GstModule],
  controllers: [HsnController],
  providers: [HsnService, HsnRepository],
  exports: [HsnService, HsnRepository],
})
export class HsnModule {}
