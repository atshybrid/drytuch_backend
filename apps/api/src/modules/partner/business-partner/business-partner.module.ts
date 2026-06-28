import { Module } from '@nestjs/common';
import { BusinessPartnerController } from './business-partner.controller';
import { BusinessPartnerService } from './business-partner.service';
import { BusinessPartnerRepository } from './repositories/business-partner.repository';
import { GstinLookupService } from './gstin-lookup.service';

@Module({
  controllers: [BusinessPartnerController],
  providers: [BusinessPartnerService, BusinessPartnerRepository, GstinLookupService],
  exports: [BusinessPartnerService, BusinessPartnerRepository, GstinLookupService],
})
export class BusinessPartnerModule {}
