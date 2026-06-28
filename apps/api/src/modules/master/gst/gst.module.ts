import { Module } from '@nestjs/common';
import { GstController } from './gst.controller';
import { GstService } from './gst.service';
import { GstRepository } from './repositories/gst.repository';

@Module({
  controllers: [GstController],
  providers: [GstService, GstRepository],
  exports: [GstService, GstRepository],
})
export class GstModule {}
