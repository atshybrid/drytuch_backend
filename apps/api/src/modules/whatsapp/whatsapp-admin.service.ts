import { Injectable } from '@nestjs/common';
import { WhatsAppService } from './whatsapp.service';
import { templateKeysForIndustry, WHATSAPP_INDUSTRY_OPTIONS, type WhatsAppIndustrySlug } from './whatsapp-industry';
import { WhatsAppClient } from './whatsapp.client';
import { normalizeWhatsAppPhone } from '../salon/salon-billing.util';

@Injectable()
export class WhatsAppAdminService {
  constructor(
    private readonly whatsapp: WhatsAppService,
    private readonly client: WhatsAppClient,
  ) {}

  industries() {
    return { industries: WHATSAPP_INDUSTRY_OPTIONS };
  }

  status() {
    return this.whatsapp.getGlobalStatus();
  }

  async templates(industry: string) {
    const keys = templateKeysForIndustry(industry || 'ALL');
    return {
      industry: (industry || 'ALL').toUpperCase(),
      keys,
      ...(await this.whatsapp.listGlobalTemplates(keys)),
    };
  }

  async ensure(industry: string) {
    const slug = (industry || 'ALL').toUpperCase() as WhatsAppIndustrySlug;
    const keys = templateKeysForIndustry(slug);
    return {
      industry: slug,
      keys,
      ...(await this.whatsapp.ensureGlobalTemplates(keys)),
    };
  }

  async testTemplate(opts: {
    to: string;
    templateName: string;
    language: string;
    bodyParams?: string[];
  }) {
    const creds = this.whatsapp.globalCreds();
    if (!creds) {
      return { ok: false, message: 'WhatsApp global creds not configured' };
    }
    const to = normalizeWhatsAppPhone(opts.to);
    const sent = await this.client.sendTemplate(
      creds,
      to,
      opts.templateName,
      opts.language,
      opts.bodyParams ?? [],
    );
    return { ok: true, to, messageId: sent.messageId };
  }
}
