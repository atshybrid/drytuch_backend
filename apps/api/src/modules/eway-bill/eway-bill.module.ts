import { Module } from '@nestjs/common';
import { EwayBillClient } from './eway-bill.client';
import { EwayBillController } from './eway-bill.controller';
import { EwayBillService } from './eway-bill.service';

@Module({
  controllers: [EwayBillController],
  providers: [EwayBillService, EwayBillClient],
  exports: [EwayBillService],
})
export class EwayBillModule {}
