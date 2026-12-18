import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeWhatsAppPhone } from '../salon/salon-billing.util';
import { WhatsAppClient, WhatsAppCreds } from './whatsapp.client';
import {
  WHATSAPP_TEMPLATES,
  WhatsAppTemplateKey,
  salonTemplateKeys,
  storeTemplateKeys,
  workspaceTemplateKeys,
  templateByKey,
} from './whatsapp.templates';

export type SendResult =
  | {
      mode: 'api';
      sent: true;
      to: string;
      messageId: string | null;
      template: string;
      source: 'tenant' | 'global';
    }
  | {
      mode: 'link';
      sent: false;
      to: string;
      url: string;
      message: string;
      hint: string;
    };

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly client: WhatsAppClient,
  ) {}

  globalCreds(): WhatsAppCreds | null {
    const enabled = this.config.get<string>('WHATSAPP_ENABLED');
    if (enabled === 'false' || enabled === '0') return null;
    const accessToken = this.config.get<string>('WHATSAPP_ACCESS_TOKEN')?.trim();
    const phoneNumberId = this.config
      .get<string>('WHATSAPP_PHONE_NUMBER_ID')
      ?.trim();
    if (!accessToken || !phoneNumberId) return null;
    return {
      accessToken,
      phoneNumberId,
      businessAccountId:
        this.config.get<string>('WHATSAPP_BUSINESS_ACCOUNT_ID')?.trim() || null,
      apiVersion: this.config.get<string>('WHATSAPP_API_VERSION')?.trim() || 'v21.0',
      source: 'global',
    };
  }

  async getGlobalStatus() {
    const creds = this.globalCreds();
    const webhookToken = this.config.get<string>('WHATSAPP_WEBHOOK_VERIFY_TOKEN')?.trim();
    const publicApi =
      this.config.get<string>('PUBLIC_API_URL')?.trim() ||
      this.config.get<string>('API_PUBLIC_URL')?.trim() ||
      'https://api.gumasta.amoghnya.in';
    return {
      configured: Boolean(creds),
      phoneNumberIdMasked: creds?.phoneNumberId ? `${creds.phoneNumberId.slice(0, 4)}…` : null,
      businessAccountIdMasked: creds?.businessAccountId
        ? `${creds.businessAccountId.slice(0, 4)}…`
        : null,
      otpTemplateName:
        this.config.get<string>('WHATSAPP_OTP_TEMPLATE_NAME')?.trim() ||
        this.config.get<string>('WHATSAPP_TEMPLATE_NAME')?.trim() ||
        'gumasta_app_otp',
      webhook: {
        url: `${publicApi.replace(/\/$/, '')}/webhooks/whatsapp`,
        verifyTokenConfigured: Boolean(webhookToken),
      },
    };
  }

  async listGlobalTemplates(keys: WhatsAppTemplateKey[]) {
    const creds = this.globalCreds();
    if (!creds?.businessAccountId) {
      return {
        ok: false,
        message: 'WHATSAPP_BUSINESS_ACCOUNT_ID required',
        templates: [] as unknown[],
      };
    }
    let remote: Awaited<ReturnType<WhatsAppClient['listTemplates']>> = [];
    try {
      remote = await this.client.listTemplates(creds);
    } catch (e) {
      return {
        ok: false,
        message: String(e instanceof Error ? e.message : e),
        templates: [],
      };
    }
    const templates = keys.map((key) => {
      const def = templateByKey(key);
      const match = remote.find(
        (t) =>
          t.name === def.name &&
          (t.language === def.language || t.language?.startsWith(def.language)),
      );
      return {
        key,
        name: def.name,
        language: def.language,
        category: def.category,
        status: match?.status?.toUpperCase() ?? 'MISSING',
        rejectedReason: match?.rejected_reason,
        industryUse: def.body.slice(0, 80),
      };
    });
    return { ok: true, templates, metaCount: remote.length };
  }

  async ensureGlobalTemplates(keys: WhatsAppTemplateKey[]) {
    const creds = this.globalCreds();
    if (!creds) {
      return {
        ok: false,
        message: 'Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ENABLED',
        results: [] as unknown[],
      };
    }
    if (!creds.businessAccountId) {
      return {
        ok: false,
        message: 'WHATSAPP_BUSINESS_ACCOUNT_ID required (Gumasta WABA id, not Meta business portfolio id)',
        results: [],
      };
    }

    let remote: Awaited<ReturnType<WhatsAppClient['listTemplates']>> = [];
    try {
      remote = await this.client.listTemplates(creds);
    } catch (e) {
      return { ok: false, message: String(e instanceof Error ? e.message : e), results: [] };
    }

    const results: Array<Record<string, unknown>> = [];
    for (const key of keys) {
      const def = templateByKey(key);
      const existing = remote.find(
        (t) =>
          t.name === def.name &&
          (t.language === def.language || t.language?.startsWith(def.language)),
      );
      const status = existing?.status?.toUpperCase() ?? 'MISSING';
      if (status === 'APPROVED' || status === 'PENDING' || status === 'IN_APPEAL') {
        results.push({ key, name: def.name, action: 'none', status, rejectedReason: existing?.rejected_reason });
        continue;
      }
      try {
        const created = await this.client.createTemplate(creds, def);
        results.push({
          key,
          name: def.name,
          action: status === 'REJECTED' ? 'recreate' : 'create',
          status: created.status ?? 'PENDING',
          id: created.id,
        });
      } catch (e) {
        results.push({
          key,
          name: def.name,
          action: 'error',
          status,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    const approved = results.filter((r) => r.status === 'APPROVED' || r.action === 'none').length;
    return {
      ok: true,
      message:
        'Submitted to Meta — PENDING until approved (24h). APPROVED templates can be sent live.',
      approvedOrExisting: approved,
      results,
    };
  }

  async resolveSalonCreds(tenantId: string): Promise<WhatsAppCreds | null> {
    const s = await this.prisma.salonSettings.findUnique({
      where: { tenantId },
    });
    if (s?.whatsappAccessToken && s?.whatsappPhoneNumberId) {
      return {
        accessToken: s.whatsappAccessToken,
        phoneNumberId: s.whatsappPhoneNumberId,
        businessAccountId: s.whatsappBusinessAccountId ?? null,
        apiVersion: s.whatsappApiVersion ?? 'v21.0',
        source: 'tenant',
      };
    }
    return this.globalCreds();
  }

  async resolveStoreCreds(tenantId: string): Promise<WhatsAppCreds | null> {
    const s = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    if (s?.whatsappAccessToken && s?.whatsappPhoneNumberId) {
      return {
        accessToken: s.whatsappAccessToken,
        phoneNumberId: s.whatsappPhoneNumberId,
        businessAccountId: s.whatsappBusinessAccountId ?? null,
        apiVersion: s.whatsappApiVersion ?? 'v21.0',
        source: 'tenant',
      };
    }
    return this.globalCreds();
  }

  async resolveWorkspaceCreds(tenantId: string): Promise<WhatsAppCreds | null> {
    const s = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (s?.whatsappAccessToken && s?.whatsappPhoneNumberId) {
      return {
        accessToken: s.whatsappAccessToken,
        phoneNumberId: s.whatsappPhoneNumberId,
        businessAccountId: s.whatsappBusinessAccountId ?? null,
        apiVersion: s.whatsappApiVersion ?? 'v21.0',
        source: 'tenant',
      };
    }
    return this.globalCreds();
  }

  private async resolveCreds(kind: 'salon' | 'store' | 'workspace', tenantId: string) {
    if (kind === 'salon') return this.resolveSalonCreds(tenantId);
    if (kind === 'store') return this.resolveStoreCreds(tenantId);
    return this.resolveWorkspaceCreds(tenantId);
  }

  private templateKeysFor(kind: 'salon' | 'store' | 'workspace') {
    if (kind === 'salon') return salonTemplateKeys();
    if (kind === 'store') return storeTemplateKeys();
    return workspaceTemplateKeys();
  }

  async getStatus(kind: 'salon' | 'store' | 'workspace', tenantId: string) {
    const creds = await this.resolveCreds(kind, tenantId);
    const global = this.globalCreds();
    const keys = this.templateKeysFor(kind);

    let templates: Array<{
      key: WhatsAppTemplateKey;
      name: string;
      status: string;
      language: string;
      rejectedReason?: string;
    }> = keys.map((key) => {
      const def = templateByKey(key);
      return {
        key,
        name: def.name,
        status: 'MISSING',
        language: def.language,
      };
    });

    if (creds?.businessAccountId) {
      try {
        const remote = await this.client.listTemplates(creds);
        templates = keys.map((key) => {
          const def = templateByKey(key);
          const match = remote.find(
            (t) =>
              t.name === def.name &&
              (t.language === def.language ||
                t.language?.startsWith(def.language)),
          );
          return {
            key,
            name: def.name,
            status: match?.status?.toUpperCase() ?? 'MISSING',
            language: def.language,
            rejectedReason: match?.rejected_reason,
          };
        });
      } catch (e) {
        this.logger.warn(`listTemplates: ${String(e)}`);
      }
    }

    return {
      configured: Boolean(creds),
      source: creds?.source ?? null,
      hasGlobal: Boolean(global),
      hasBusinessAccountId: Boolean(creds?.businessAccountId),
      phoneNumberIdMasked: creds?.phoneNumberId
        ? `${creds.phoneNumberId.slice(0, 4)}…`
        : null,
      templates,
      required: WHATSAPP_TEMPLATES.filter((t) => keys.includes(t.key)).map(
        (t) => ({
          key: t.key,
          name: t.name,
          body: t.body,
          category: t.category,
        }),
      ),
    };
  }

  /**
   * List Meta templates + create any missing required ones (requests approval).
   */
  async ensureTemplates(kind: 'salon' | 'store' | 'workspace', tenantId: string) {
    const creds = await this.resolveCreds(kind, tenantId);
    if (!creds) {
      return {
        ok: false,
        message:
          'No WhatsApp credentials. Add tenant keys in Settings or set global WHATSAPP_* env.',
        results: [] as unknown[],
      };
    }
    if (!creds.businessAccountId) {
      return {
        ok: false,
        message:
          'WhatsApp Business Account ID required to sync templates (tenant or WHATSAPP_BUSINESS_ACCOUNT_ID).',
        results: [] as unknown[],
      };
    }

    const keys = this.templateKeysFor(kind);
    let remote: Awaited<ReturnType<WhatsAppClient['listTemplates']>> = [];
    try {
      remote = await this.client.listTemplates(creds);
    } catch (e) {
      return {
        ok: false,
        message: String(e instanceof Error ? e.message : e),
        results: [],
      };
    }

    const results: Array<Record<string, unknown>> = [];
    for (const key of keys) {
      const def = templateByKey(key);
      const existing = remote.find(
        (t) =>
          t.name === def.name &&
          (t.language === def.language || t.language?.startsWith(def.language)),
      );
      const status = existing?.status?.toUpperCase() ?? 'MISSING';

      if (status === 'APPROVED' || status === 'PENDING' || status === 'IN_APPEAL') {
        results.push({
          key,
          name: def.name,
          action: 'none',
          status,
          rejectedReason: existing?.rejected_reason,
        });
        continue;
      }

      // MISSING or REJECTED → request (re)create
      try {
        const created = await this.client.createTemplate(creds, def);
        results.push({
          key,
          name: def.name,
          action: status === 'REJECTED' ? 'recreate' : 'create',
          status: created.status ?? 'PENDING',
          id: created.id,
        });
      } catch (e) {
        results.push({
          key,
          name: def.name,
          action: 'error',
          status,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return {
      ok: true,
      source: creds.source,
      message: 'Template sync complete — PENDING templates await Meta approval',
      results,
    };
  }

  async sendTemplateMessage(opts: {
    creds: WhatsAppCreds;
    to: string;
    key: WhatsAppTemplateKey;
    params: string[];
    /** Free-text fallback for wa.me / session text */
    fallbackText: string;
  }): Promise<SendResult> {
    const to = normalizeWhatsAppPhone(opts.to);
    const def = templateByKey(opts.key);

    try {
      const sent = await this.client.sendTemplate(
        opts.creds,
        to,
        def.name,
        def.language,
        opts.params.map((p) => String(p ?? '').slice(0, 1024) || '-'),
      );
      return {
        mode: 'api',
        sent: true,
        to,
        messageId: sent.messageId,
        template: def.name,
        source: opts.creds.source,
      };
    } catch (templateErr) {
      this.logger.warn(
        `Template ${def.name} send failed: ${String(templateErr)} — trying text`,
      );
      try {
        const sent = await this.client.sendText(
          opts.creds,
          to,
          opts.fallbackText,
        );
        return {
          mode: 'api',
          sent: true,
          to,
          messageId: sent.messageId,
          template: 'text_fallback',
          source: opts.creds.source,
        };
      } catch (textErr) {
        this.logger.warn(`Text send failed: ${String(textErr)}`);
      }
    }

    return {
      mode: 'link',
      sent: false,
      to,
      url: `https://wa.me/${to}?text=${encodeURIComponent(opts.fallbackText)}`,
      message: opts.fallbackText,
      hint:
        'Template may be pending Meta approval, or open wa.me link to send manually',
    };
  }

  waMeLink(to: string, message: string): SendResult {
    const phone = normalizeWhatsAppPhone(to);
    return {
      mode: 'link',
      sent: false,
      to: phone,
      url: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
      message,
      hint: 'Configure WHATSAPP_* env or tenant WhatsApp keys in Settings',
    };
  }

  async sendAuthOtpTemplate(
    creds: WhatsAppCreds,
    to: string,
    opts: {
      templateName: string;
      language: string;
      otp: string;
      purpose: string;
      ttlText: string;
      supportMobile: string;
      mode?: 'auth' | 'body4';
    },
  ) {
    const phone = normalizeWhatsAppPhone(to);
    const sent = await this.client.sendAuthOtpTemplate(
      creds,
      phone,
      opts.templateName,
      opts.language,
      {
        otp: opts.otp,
        purpose: opts.purpose,
        ttlText: opts.ttlText,
        supportMobile: opts.supportMobile,
        mode: opts.mode,
      },
    );
    return {
      mode: 'api' as const,
      sent: true,
      to: phone,
      messageId: sent.messageId,
      template: opts.templateName,
      source: creds.source,
    };
  }

  async sendTextMessage(opts: {
    creds: WhatsAppCreds;
    to: string;
    text: string;
    previewUrl?: boolean;
  }) {
    const to = normalizeWhatsAppPhone(opts.to);
    const sent = await this.client.sendText(
      opts.creds,
      to,
      opts.text,
      opts.previewUrl ?? false,
    );
    return {
      mode: 'api' as const,
      sent: true,
      to,
      messageId: sent.messageId,
      template: 'text',
      source: opts.creds.source,
    };
  }
}
