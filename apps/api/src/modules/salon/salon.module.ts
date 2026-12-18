import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { SalonController } from './salon.controller';
import { SalonPlatformController } from './salon-platform.controller';
import { SalonPlatformService } from './salon-platform.service';
import { SalonService } from './salon.service';

@Module({
  imports: [AuthModule, WhatsAppModule],
  controllers: [SalonController, SalonPlatformController],
  providers: [SalonService, SalonPlatformService],
  exports: [SalonService, SalonPlatformService],
})
export class SalonModule {}
