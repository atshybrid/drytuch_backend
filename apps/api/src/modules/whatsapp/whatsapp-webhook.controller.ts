import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorator';
import { WhatsAppWebhookService } from './whatsapp-webhook.service';

/**
 * Meta WhatsApp Cloud API webhook (no /api/v1 prefix).
 * Callback URL: https://api.gumasta.amoghnya.in/webhooks/whatsapp
 * Verify token: WHATSAPP_WEBHOOK_VERIFY_TOKEN
 */
@ApiExcludeController()
@Public()
@Controller()
export class WhatsAppWebhookController {
  private readonly log = new Logger(WhatsAppWebhookController.name);

  constructor(private readonly webhooks: WhatsAppWebhookService) {}

  @Get('webhooks/whatsapp')
  @HttpCode(200)
  verifyOrHealth(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (mode === 'subscribe' && token) {
      try {
        const plain = this.webhooks.verifySubscribe(mode, token, challenge);
        res.type('text/plain').send(plain);
        return;
      } catch (e) {
        if (e instanceof UnauthorizedException) throw e;
        throw new UnauthorizedException('Webhook verify failed');
      }
    }
    return {
      ok: true,
      service: 'gumasta-whatsapp-webhook',
      verifyConfigured: Boolean(this.webhooks.verifyToken()),
    };
  }

  /** Meta dashboard "Callback URL" — same path as GET health; POST for events. */
  @Post('webhooks/whatsapp')
  @HttpCode(200)
  onEvent(@Body() payload: Record<string, unknown>) {
    try {
      this.webhooks.processPayload(payload as Parameters<WhatsAppWebhookService['processPayload']>[0]);
    } catch (e) {
      this.log.warn(`WhatsApp webhook process error: ${e instanceof Error ? e.message : String(e)}`);
    }
    return { ok: true };
  }
}
