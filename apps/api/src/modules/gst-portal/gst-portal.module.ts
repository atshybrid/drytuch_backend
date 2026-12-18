import { Module } from '@nestjs/common';
import { GstPortalClient } from './gst-portal.client';
import { GstPortalController } from './gst-portal.controller';
import { GstPortalService } from './gst-portal.service';
import { ManufacturingAccountingService } from '../manufacturing/manufacturing-accounting.service';

@Module({
  controllers: [GstPortalController],
  providers: [GstPortalService, GstPortalClient, ManufacturingAccountingService],
  exports: [GstPortalService],
})
export class GstPortalModule {}
