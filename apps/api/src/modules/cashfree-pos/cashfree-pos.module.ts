import { Module } from '@nestjs/common';
import { ManufacturingModule } from '../manufacturing/manufacturing.module';
import { CashfreeWebhookController } from './cashfree-webhook.controller';
import { CashfreeWebhookService } from './cashfree-webhook.service';
import { PosController } from './pos.controller';
import { PosPaymentService } from './pos-payment.service';
import { PosGateway } from './pos.gateway';

@Module({
  imports: [ManufacturingModule],
  controllers: [CashfreeWebhookController, PosController],
  providers: [CashfreeWebhookService, PosPaymentService, PosGateway],
  exports: [PosPaymentService, PosGateway],
})
export class CashfreePosModule {}
