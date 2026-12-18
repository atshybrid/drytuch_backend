import { Injectable } from '@nestjs/common';
import {
  TenantContext,
  PurchaseDraft,
  SalesDraft,
  OcrRawTextResult,
  AiAssistantAnswer,
  AiCapabilities,
  BusinessAiContext,
} from '@gumasta/types';
import { AiClientService } from './ai-client.service';
import { AiContextService } from './ai-context.service';
import { AiMatcherService } from './ai-matcher.service';

@Injectable()
export class AiService {
  constructor(
    private readonly aiClient: AiClientService,
    private readonly aiContext: AiContextService,
    private readonly aiMatcher: AiMatcherService,
  ) {}

  getCapabilities(): Promise<AiCapabilities> {
    return this.aiClient.getCapabilities();
  }

  async getBusinessContext(ctx: TenantContext): Promise<BusinessAiContext> {
    return this.aiContext.buildBusinessContext(ctx);
  }

  async scanPurchaseInvoice(
    ctx: TenantContext,
    file: Express.Multer.File,
  ): Promise<PurchaseDraft> {
    const catalogHints = await this.aiContext.getCatalogHints(ctx.tenantId);
    const draft = await this.aiClient.postMultipart<PurchaseDraft>(
      '/v1/ocr/purchase-draft',
      file,
      { catalogHints: JSON.stringify(catalogHints) },
    );
    return this.aiMatcher.enrichPurchaseDraft(ctx.tenantId, draft);
  }

  ocrRawText(file: Express.Multer.File) {
    return this.aiClient.postMultipart<OcrRawTextResult>('/v1/ocr/raw-text', file);
  }

  async voiceToSalesInvoice(
    ctx: TenantContext,
    file: Express.Multer.File,
    language: 'te' | 'en' | 'hi' | 'auto' = 'te',
  ): Promise<SalesDraft> {
    const catalogHints = await this.aiContext.getCatalogHints(ctx.tenantId);
    const draft = await this.aiClient.postMultipart<SalesDraft>(
      '/v1/voice/sales-draft',
      file,
      {
        catalogHints: JSON.stringify(catalogHints),
        ...(language !== 'auto' ? { language } : {}),
      },
    );
    return this.aiMatcher.enrichSalesDraft(ctx.tenantId, draft);
  }

  async smartParseSalesTranscript(
    ctx: TenantContext,
    transcript: string,
    language: 'te' | 'en' | 'hi' | 'auto' = 'te',
  ): Promise<SalesDraft> {
    const catalogHints = await this.aiContext.getCatalogHints(ctx.tenantId);
    const draft = await this.aiClient.postJson<SalesDraft>('/v1/voice/smart-parse', {
      transcript,
      language,
      catalogHints,
    });
    return this.aiMatcher.enrichSalesDraft(ctx.tenantId, draft);
  }

  async transcribeVoice(
    file: Express.Multer.File,
    language: 'te' | 'en' | 'hi' | 'auto' = 'auto',
  ) {
    return this.aiClient.postMultipart<{ text: string; language?: string; engine: string }>(
      '/v1/voice/transcribe',
      file,
      language !== 'auto' ? { language } : undefined,
    );
  }

  async askAssistant(
    ctx: TenantContext,
    question: string,
    language: 'te' | 'en' | 'hi' | 'auto' = 'auto',
  ): Promise<AiAssistantAnswer> {
    const businessContext = await this.aiContext.buildBusinessContext(ctx);
    return this.askAssistantWithContext(question, businessContext, language);
  }

  askAssistantWithContext(
    question: string,
    businessContext: BusinessAiContext | Record<string, unknown>,
    language: 'te' | 'en' | 'hi' | 'auto' = 'auto',
  ): Promise<AiAssistantAnswer> {
    return this.aiClient.postJson<AiAssistantAnswer>('/v1/assistant/answer', {
      question,
      language,
      businessContext: businessContext as Record<string, unknown>,
    });
  }

  async askAssistantByVoice(
    ctx: TenantContext,
    file: Express.Multer.File,
    language: 'te' | 'en' | 'hi' | 'auto' = 'auto',
  ): Promise<AiAssistantAnswer & { transcript: string }> {
    const { text } = await this.transcribeVoice(file, language);
    const answer = await this.askAssistant(ctx, text, language);
    return { ...answer, transcript: text };
  }

  resolveProducts(ctx: TenantContext, query: string, limit = 8) {
    return this.aiMatcher.resolveProducts(ctx.tenantId, query, limit);
  }

  learnAlias(ctx: TenantContext, productId: string, alias: string, variantId?: string) {
    return this.aiMatcher.learnAlias(ctx.tenantId, productId, alias, variantId);
  }
}
