import { Module } from '@nestjs/common';
import { RouteController } from './route.controller';
import { RouteService } from './route.service';
import { RouteRepository } from './repositories/route.repository';
import { TerritoryModule } from '../territory/territory.module';

@Module({
  imports: [TerritoryModule],
  controllers: [RouteController],
  providers: [RouteService, RouteRepository],
  exports: [RouteService, RouteRepository],
})
export class RouteModule {}
