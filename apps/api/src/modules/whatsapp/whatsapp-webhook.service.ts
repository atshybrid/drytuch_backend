import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { WhatsAppEcomInboundService } from '../storefront/services/whatsapp-ecom-inbound.service';

type WhatsAppWebhookPayload = {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: { phone_number_id?: string; display_phone_number?: string };
        statuses?: Array<{
          id?: string;
          status?: string;
          timestamp?: string;
          recipient_id?: string;
          errors?: Array<{ code?: number; title?: string }>;
        }>;
        messages?: Array<{
          from?: string;
          id?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
          interactive?: {
            type?: string;
            button_reply?: { id?: string; title?: string };
            list_reply?: { id?: string; title?: string; description?: string };
          };
        }>;
        message_template_name?: string;
        event?: string;
        reason?: string;
      };
    }>;
  }>;
};

@Injectable()
export class WhatsAppWebhookService {
  private readonly log = new Logger(WhatsAppWebhookService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly moduleRef: ModuleRef,
  ) {}

  private ecomInbound(): WhatsAppEcomInboundService | undefined {
    try {
      return this.moduleRef.get(WhatsAppEcomInboundService, { strict: false });
    } catch {
      return undefined;
    }
  }

  verifyToken(): string {
    return this.config.get<string>('WHATSAPP_WEBHOOK_VERIFY_TOKEN')?.trim() ?? '';
  }

  verifySubscribe(mode: string | undefined, token: string | undefined, challenge: string | undefined): string {
    const expected = this.verifyToken();
    if (!expected) {
      this.log.warn('WHATSAPP_WEBHOOK_VERIFY_TOKEN is not set');
      throw new UnauthorizedException('Webhook verify token not configured');
    }
    if (mode !== 'subscribe' || token !== expected) {
      throw new UnauthorizedException('Webhook verify failed');
    }
    if (!challenge) {
      throw new UnauthorizedException('Missing hub.challenge');
    }
    return challenge;
  }

  /** Acknowledge fast; log delivery/read/errors for ops. */
  processPayload(payload: WhatsAppWebhookPayload): void {
    if (payload.object !== 'whatsapp_business_account') {
      this.log.debug(`WhatsApp webhook ignored object=${payload.object ?? '(none)'}`);
      return;
    }
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field === 'message_template_status_update') {
          const v = change.value as { message_template_name?: string; event?: string; reason?: string };
          this.log.log(
            `WhatsApp template ${v.message_template_name ?? '?'} event=${v.event ?? '?'}${v.reason ? ` reason=${v.reason}` : ''}`,
          );
          continue;
        }
        if (change.field !== 'messages') continue;
        const v = change.value;
        const phoneNumberId = v?.metadata?.phone_number_id?.trim() ?? '';
        for (const st of v?.statuses ?? []) {
          const err = st.errors?.[0];
          this.log.log(
            `WhatsApp status id=${st.id ?? '?'} to=${st.recipient_id ?? '?'} status=${st.status ?? '?'}${
              err ? ` err=${err.code} ${err.title}` : ''
            }`,
          );
        }
        for (const msg of v?.messages ?? []) {
          if (!msg.from || !phoneNumberId) continue;
          if (msg.type === 'text' && msg.text?.body) {
            this.log.log(`WhatsApp inbound from=${msg.from} text=${msg.text.body.slice(0, 120)}`);
            void this.ecomInbound()
              ?.handleText({
                from: msg.from,
                text: msg.text.body,
                phoneNumberId,
                messageId: msg.id,
              })
              .catch((e) =>
                this.log.warn(`Ecom bot: ${e instanceof Error ? e.message : String(e)}`),
              );
          } else if (msg.type === 'interactive' && msg.interactive?.button_reply?.id) {
            const id = msg.interactive.button_reply.id;
            this.log.log(`WhatsApp button from=${msg.from} id=${id}`);
            void this.ecomInbound()
              ?.handleButton(msg.from, phoneNumberId, id)
              .catch((e) =>
                this.log.warn(`Ecom bot button: ${e instanceof Error ? e.message : String(e)}`),
              );
          } else if (msg.type === 'interactive' && msg.interactive?.list_reply?.id) {
            const id = msg.interactive.list_reply.id;
            this.log.log(`WhatsApp list from=${msg.from} id=${id}`);
            void this.ecomInbound()
              ?.handleListReply(msg.from, phoneNumberId, id)
              .catch((e) =>
                this.log.warn(`Ecom bot list: ${e instanceof Error ? e.message : String(e)}`),
              );
          } else if (msg.type) {
            this.log.log(`WhatsApp inbound from=${msg.from ?? '?'} type=${msg.type}`);
          }
        }
      }
    }
  }
}
