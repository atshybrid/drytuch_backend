import { Module } from '@nestjs/common';
import { HostRoutingController } from './host-routing.controller';
import { HostRoutingService } from './host-routing.service';

@Module({
  controllers: [HostRoutingController],
  providers: [HostRoutingService],
  exports: [HostRoutingService],
})
export class HostRoutingModule {}
