import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/decorators/auth.decorator';
import { CashfreeWebhookService } from './cashfree-webhook.service';

@ApiExcludeController()
@Public()
@Controller()
export class CashfreeWebhookController {
  constructor(private readonly webhooks: CashfreeWebhookService) {}

  /** Cashfree dashboard “Test endpoint” often probes with GET first. */
  @Get('webhooks/cashfree')
  @HttpCode(200)
  ping() {
    return { ok: true, service: 'gumasta-cashfree-pos-webhook' };
  }

  @Post('webhooks/cashfree')
  @HttpCode(200)
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-webhook-signature') signature?: string,
    @Headers('x-webhook-timestamp') timestamp?: string,
  ) {
    const rawBody =
      req.rawBody instanceof Buffer
        ? req.rawBody.toString('utf8')
        : typeof req.rawBody === 'string'
          ? req.rawBody
          : '';
    if (!rawBody) {
      throw new UnauthorizedException('empty body');
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      throw new UnauthorizedException('invalid json');
    }
    await this.webhooks.assertSignature(rawBody, timestamp, signature, payload);
    const eventType = String(payload.type ?? payload.event ?? 'UNKNOWN');
    setImmediate(() => {
      void this.webhooks.processPayload(eventType, payload).catch((err) => {
        /* service logs errors */
        void err;
      });
    });
    return { ok: true };
  }
}
