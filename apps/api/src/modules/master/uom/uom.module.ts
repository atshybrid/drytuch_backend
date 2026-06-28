import { Module } from '@nestjs/common';
import { UomController } from './uom.controller';
import { UomService } from './uom.service';
import { UomRepository } from './repositories/uom.repository';

@Module({
  controllers: [UomController],
  providers: [UomService, UomRepository],
  exports: [UomService, UomRepository],
})
export class UomModule {}
