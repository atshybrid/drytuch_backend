import { Module } from '@nestjs/common';
import { SacController } from './sac.controller';
import { SacService } from './sac.service';
import { SacRepository } from './repositories/sac.repository';
import { GstModule } from '../gst/gst.module';

@Module({
  imports: [GstModule],
  controllers: [SacController],
  providers: [SacService, SacRepository],
  exports: [SacService, SacRepository],
})
export class SacModule {}
