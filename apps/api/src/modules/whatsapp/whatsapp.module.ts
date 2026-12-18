import { Module } from '@nestjs/common';
import { WhatsAppClient } from './whatsapp.client';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { WhatsAppWebhookService } from './whatsapp-webhook.service';
import { WhatsAppAdminController } from './whatsapp-admin.controller';
import { WhatsAppAdminService } from './whatsapp-admin.service';

@Module({
  controllers: [WhatsAppWebhookController, WhatsAppAdminController],
  providers: [WhatsAppClient, WhatsAppService, WhatsAppWebhookService, WhatsAppAdminService],
  exports: [WhatsAppClient, WhatsAppService],
})
export class WhatsAppModule {}
