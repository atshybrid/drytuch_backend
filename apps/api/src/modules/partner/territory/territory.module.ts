import { Module } from '@nestjs/common';
import { TerritoryController } from './territory.controller';
import { TerritoryService } from './territory.service';
import { TerritoryRepository } from './repositories/territory.repository';

@Module({
  controllers: [TerritoryController],
  providers: [TerritoryService, TerritoryRepository],
  exports: [TerritoryService, TerritoryRepository],
})
export class TerritoryModule {}
