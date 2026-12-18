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
import { Public } from '../../../common/decorators/auth.decorator';
import { RazorpayGlobalWebhookService } from '../services/razorpay-global-webhook.service';

/**
 * Global Razorpay webhook — register this URL in Razorpay Dashboard
 * (Account & Settings → Webhooks), not a per-store URL.
 *
 * Production: https://api.gumasta.amoghnya.in/webhooks/razorpay
 */
@ApiExcludeController()
@Public()
@Controller()
export class RazorpayWebhookController {
  constructor(private readonly webhooks: RazorpayGlobalWebhookService) {}

  @Get('webhooks/razorpay')
  @HttpCode(200)
  ping() {
    return {
      ok: true,
      service: 'gumasta-razorpay-webhook',
      configured: Boolean(this.webhooks.webhookSecret()),
    };
  }

  @Post('webhooks/razorpay')
  @HttpCode(200)
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature?: string,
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
    await this.webhooks.assertSignature(rawBody, signature);

    let parsed: { event?: string; payload?: Record<string, unknown> };
    try {
      parsed = JSON.parse(rawBody) as { event?: string; payload?: Record<string, unknown> };
    } catch {
      throw new UnauthorizedException('invalid json');
    }

    const event = String(parsed.event ?? '');
    const payload = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {};
    setImmediate(() => {
      void this.webhooks.processEvent(event, payload);
    });
    return { ok: true };
  }
}
