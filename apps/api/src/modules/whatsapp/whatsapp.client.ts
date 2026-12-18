import { Injectable, Logger } from '@nestjs/common';
import type { WhatsAppTemplateDef } from './whatsapp.templates';

export type WhatsAppCreds = {
  accessToken: string;
  phoneNumberId: string;
  businessAccountId: string | null;
  apiVersion: string;
  source: 'tenant' | 'global';
};

export type GraphTemplate = {
  id?: string;
  name: string;
  status?: string;
  language?: string;
  category?: string;
  rejected_reason?: string;
};

@Injectable()
export class WhatsAppClient {
  private readonly logger = new Logger(WhatsAppClient.name);

  private base(version: string) {
    return `https://graph.facebook.com/${version}`;
  }

  async listTemplates(creds: WhatsAppCreds): Promise<GraphTemplate[]> {
    if (!creds.businessAccountId) {
      throw new Error('WhatsApp Business Account ID required to list templates');
    }
    const url = `${this.base(creds.apiVersion)}/${creds.businessAccountId}/message_templates?limit=100`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
    });
    const body = (await res.json().catch(() => ({}))) as {
      data?: GraphTemplate[];
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new Error(body.error?.message ?? `List templates failed (${res.status})`);
    }
    return body.data ?? [];
  }

  async createTemplate(
    creds: WhatsAppCreds,
    def: WhatsAppTemplateDef,
  ): Promise<{ id?: string; status?: string; raw: unknown }> {
    if (!creds.businessAccountId) {
      throw new Error('WhatsApp Business Account ID required to create templates');
    }
    const url = `${this.base(creds.apiVersion)}/${creds.businessAccountId}/message_templates`;
    const components =
      def.category === 'AUTHENTICATION' && def.key === 'mobile_otp'
        ? [
            // Meta auth template: body text is fixed by Meta ("{{1}} is your verification code.").
            { type: 'BODY', add_security_recommendation: true },
            { type: 'FOOTER', code_expiration_minutes: 10 },
            {
              type: 'BUTTONS',
              buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }],
            },
          ]
        : [
            {
              type: 'BODY',
              text: def.body,
              example: { body_text: [def.example] },
            },
          ];
    const payload = {
      name: def.name,
      language: def.language,
      category: def.category,
      components,
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (body as { error?: { message?: string } }).error?.message ??
        `Create template failed (${res.status})`;
      this.logger.warn(`Create ${def.name}: ${msg}`);
      throw new Error(msg);
    }
    return {
      id: (body as { id?: string }).id,
      status: (body as { status?: string }).status,
      raw: body,
    };
  }

  async sendTemplate(
    creds: WhatsAppCreds,
    to: string,
    templateName: string,
    language: string,
    bodyParams: string[],
  ): Promise<{ messageId: string | null; raw: unknown }> {
    const url = `${this.base(creds.apiVersion)}/${creds.phoneNumberId}/messages`;
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: language },
        components: [
          {
            type: 'body',
            parameters: bodyParams.map((text) => ({ type: 'text', text })),
          },
        ],
      },
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id: string }>;
    };
    if (!res.ok) {
      throw new Error(body.error?.message ?? `Send template failed (${res.status})`);
    }
    return { messageId: body.messages?.[0]?.id ?? null, raw: body };
  }

  /** AUTHENTICATION template with optional URL copy-code button (kaburlu_app_otp style). */
  async sendAuthOtpTemplate(
    creds: WhatsAppCreds,
    to: string,
    templateName: string,
    language: string,
    opts: {
      otp: string;
      purpose: string;
      ttlText: string;
      supportMobile: string;
      /** 'auth' = Meta AUTHENTICATION template (1 body param + copy-code). 'body4' = Kaburlu-style
       *  template with 4 body params (otp, purpose, ttl, support) + URL button. */
      mode?: 'auth' | 'body4';
    },
  ): Promise<{ messageId: string | null; raw: unknown }> {
    const url = `${this.base(creds.apiVersion)}/${creds.phoneNumberId}/messages`;
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: language },
        components: [
          {
            type: 'body',
            parameters:
              opts.mode === 'body4'
                ? [
                    { type: 'text', text: opts.otp },
                    { type: 'text', text: opts.purpose },
                    { type: 'text', text: opts.ttlText },
                    { type: 'text', text: opts.supportMobile },
                  ]
                : // Auth templates take exactly one body param: the code.
                  [{ type: 'text', text: opts.otp }],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: opts.otp }],
          },
        ],
      },
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id: string }>;
    };
    if (!res.ok) {
      throw new Error(body.error?.message ?? `Send OTP template failed (${res.status})`);
    }
    return { messageId: body.messages?.[0]?.id ?? null, raw: body };
  }

  async sendText(
    creds: WhatsAppCreds,
    to: string,
    text: string,
    previewUrl = false,
  ): Promise<{ messageId: string | null; raw: unknown }> {
    const url = `${this.base(creds.apiVersion)}/${creds.phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { preview_url: previewUrl, body: text },
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id: string }>;
    };
    if (!res.ok) {
      throw new Error(body.error?.message ?? `Send text failed (${res.status})`);
    }
    return { messageId: body.messages?.[0]?.id ?? null, raw: body };
  }

  async sendReplyButtons(
    creds: WhatsAppCreds,
    to: string,
    bodyText: string,
    buttons: Array<{ id: string; title: string }>,
  ): Promise<{ messageId: string | null; raw: unknown }> {
    const url = `${this.base(creds.apiVersion)}/${creds.phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: bodyText.slice(0, 1024) },
          action: {
            buttons: buttons.slice(0, 3).map((b) => ({
              type: 'reply',
              reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) },
            })),
          },
        },
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id: string }>;
    };
    if (!res.ok) {
      throw new Error(body.error?.message ?? `Send buttons failed (${res.status})`);
    }
    return { messageId: body.messages?.[0]?.id ?? null, raw: body };
  }

  async sendList(
    creds: WhatsAppCreds,
    to: string,
    bodyText: string,
    buttonLabel: string,
    sections: Array<{
      title: string;
      rows: Array<{ id: string; title: string; description?: string }>;
    }>,
  ): Promise<{ messageId: string | null; raw: unknown }> {
    const url = `${this.base(creds.apiVersion)}/${creds.phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'interactive',
        interactive: {
          type: 'list',
          body: { text: bodyText.slice(0, 1024) },
          action: {
            button: buttonLabel.slice(0, 20),
            sections: sections.map((s) => ({
              title: s.title.slice(0, 24),
              rows: s.rows.slice(0, 10).map((r) => ({
                id: r.id.slice(0, 200),
                title: r.title.slice(0, 24),
                description: r.description?.slice(0, 72),
              })),
            })),
          },
        },
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id: string }>;
    };
    if (!res.ok) {
      throw new Error(body.error?.message ?? `Send list failed (${res.status})`);
    }
    return { messageId: body.messages?.[0]?.id ?? null, raw: body };
  }
}
