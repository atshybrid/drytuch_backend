import { Module } from '@nestjs/common';
import { IndustryController } from './industry.controller';
import { IndustryService } from './industry.service';
import { IndustryRepository } from './repositories/industry.repository';

@Module({
  controllers: [IndustryController],
  providers: [IndustryService, IndustryRepository],
  exports: [IndustryService, IndustryRepository],
})
export class IndustryModule {}
