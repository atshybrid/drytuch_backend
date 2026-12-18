import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CafeMenuItemAliasSource,
  CafeMenuItemAliasStatus,
  CafeVenueScale,
  CafeVenueType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  buildCafeVoiceAliasSystemPrompt,
  buildCafeVoiceAliasUserPayload,
  type CafeVoiceIndustryContext,
  type AliasGenerationMenuRow,
} from './cafe-voice-industry-prompt.util';
import { menuTextsEquivalent, normalizeAliasForSearch } from './cafe-voice-normalize.util';

type LlmAliasItem = { menuItemId: string; aliases: string[] };

@Injectable()
export class CafeVoiceAliasAiService {
  private readonly logger = new Logger(CafeVoiceAliasAiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  isEnabled(): boolean {
    const flag = this.config.get<string>('CAFE_VOICE_ALIAS_ENABLED');
    if (flag === 'false' || flag === '0') return false;
    return Boolean(this.config.get<string>('GEMINI_API_KEY')?.trim());
  }

  async getTenantVoiceContext(tenantId: string): Promise<CafeVoiceIndustryContext | null> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { industry: { select: { code: true, name: true } } },
    });

    let settings: { venueType: CafeVenueType; venueScale: CafeVenueScale; cafeName: string } | null =
      null;
    try {
      settings = await this.prisma.cafeSettings.findUnique({
        where: { tenantId },
        select: { venueType: true, venueScale: true, cafeName: true },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('venue_type') && !msg.includes('venue_scale')) throw e;
      this.logger.warn(
        'cafe_settings venue columns missing — run packages/database/prisma/migrations/manual_cafe_venue_type.sql',
      );
      const basic = await this.prisma.cafeSettings.findUnique({
        where: { tenantId },
        select: { cafeName: true },
      });
      if (!basic) return null;
      settings = {
        cafeName: basic.cafeName,
        venueType: CafeVenueType.CAFE,
        venueScale: CafeVenueScale.SMALL,
      };
    }

    if (!settings) return null;
    return {
      venueType: settings.venueType,
      venueScale: settings.venueScale,
      cafeName: settings.cafeName,
      industryCode: tenant?.industry?.code ?? 'cafe',
      industryName: tenant?.industry?.name ?? 'Cafe',
    };
  }

  async generateAliases(
    tenantId: string,
    opts: { menuItemId?: string; regenerate?: boolean; batchSize?: number },
  ) {
    if (!this.isEnabled()) {
      throw new ServiceUnavailableException(
        'Set GEMINI_API_KEY and CAFE_VOICE_ALIAS_ENABLED=true to generate voice aliases',
      );
    }

    const ctx = await this.getTenantVoiceContext(tenantId);
    if (!ctx) throw new BadRequestException('Cafe settings not found');

    const maxPerItem = Math.min(
      20,
      Math.max(3, Number(this.config.get<string>('CAFE_VOICE_ALIAS_MAX_PER_ITEM') || 10)),
    );
    const batchSize = opts.batchSize ?? 18;

    const menuRows = await this.loadMenuRows(tenantId, opts.menuItemId);
    if (!menuRows.length) {
      return { created: 0, skipped: 0, items: 0, batches: 0 };
    }

    if (opts.regenerate) {
      const ids = menuRows.map((r) => r.menuItemId);
      await this.prisma.cafeMenuItemAlias.deleteMany({
        where: {
          tenantId,
          menuItemId: { in: ids },
          source: CafeMenuItemAliasSource.AI_GENERATED,
        },
      });
    }

    let created = 0;
    let skipped = 0;
    let batches = 0;

    for (let i = 0; i < menuRows.length; i += batchSize) {
      const chunk = menuRows.slice(i, i + batchSize);
      const llmItems = await this.callLlm(ctx, chunk, maxPerItem);
      batches += 1;
      for (const row of llmItems) {
        const menuItem = chunk.find((c) => c.menuItemId === row.menuItemId);
        if (!menuItem) continue;
        for (const alias of row.aliases) {
          const saved = await this.upsertAlias(tenantId, menuItem.name, row.menuItemId, alias);
          if (saved) created += 1;
          else skipped += 1;
        }
      }
    }

    return { created, skipped, items: menuRows.length, batches };
  }

  private async loadMenuRows(tenantId: string, menuItemId?: string): Promise<AliasGenerationMenuRow[]> {
    const items = await this.prisma.cafeMenuItem.findMany({
      where: {
        tenantId,
        deletedAt: null,
        isActive: true,
        ...(menuItemId ? { id: menuItemId } : {}),
      },
      select: {
        id: true,
        name: true,
        category: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
      take: menuItemId ? 1 : 200,
    });
    return items.map((i) => ({
      menuItemId: i.id,
      name: i.name,
      categoryName: i.category?.name ?? null,
    }));
  }

  private aliasModel(): string {
    return (
      this.config.get<string>('CAFE_VOICE_ALIAS_MODEL')?.trim() ||
      this.config.get<string>('GEMINI_MODEL')?.trim() ||
      'gemini-2.5-flash-lite'
    );
  }

  private async callLlm(
    ctx: CafeVoiceIndustryContext,
    rows: AliasGenerationMenuRow[],
    maxPerItem: number,
  ): Promise<LlmAliasItem[]> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) throw new ServiceUnavailableException('GEMINI_API_KEY missing');

    const system = buildCafeVoiceAliasSystemPrompt(ctx);
    const user = buildCafeVoiceAliasUserPayload(rows);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.aliasModel()}:generateContent?key=${apiKey}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${system}\n\nMenu JSON:\n${user}` }],
          },
        ],
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
        },
      }),
    });

    const raw = await res.text();
    if (!res.ok) {
      this.logger.warn(`Alias LLM HTTP ${res.status}: ${raw.slice(0, 200)}`);
      throw new ServiceUnavailableException('Voice alias AI request failed');
    }

    let parsed: { items?: LlmAliasItem[] };
    try {
      const json = JSON.parse(raw) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? raw;
      parsed = this.parseAliasJson(text);
    } catch (e) {
      this.logger.warn(`Alias LLM parse error: ${String(e)}`);
      throw new BadRequestException('Could not parse AI alias response');
    }

    const byId = new Map(rows.map((r) => [r.menuItemId, r.name]));
    const out: LlmAliasItem[] = [];
    for (const item of parsed.items ?? []) {
      if (!item?.menuItemId || !byId.has(item.menuItemId)) continue;
      const aliases = (item.aliases ?? [])
        .map((a) => String(a).trim())
        .filter((a) => a.length >= 2 && a.length <= 80)
        .slice(0, maxPerItem);
      out.push({ menuItemId: item.menuItemId, aliases });
    }
    return out;
  }

  private parseAliasJson(text: string): { items?: LlmAliasItem[] } {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = (fenced?.[1] ?? text).trim();
    return JSON.parse(body) as { items?: LlmAliasItem[] };
  }

  private async upsertAlias(
    tenantId: string,
    officialName: string,
    menuItemId: string,
    alias: string,
  ): Promise<boolean> {
    const trimmed = alias.trim();
    if (!trimmed || menuTextsEquivalent(trimmed, officialName)) return false;

    const normalizedAlias = normalizeAliasForSearch(trimmed);
    if (!normalizedAlias) return false;

    const existing = await this.prisma.cafeMenuItemAlias.findFirst({
      where: { tenantId, menuItemId, normalizedAlias },
    });
    if (existing) return false;

    try {
      await this.prisma.cafeMenuItemAlias.create({
        data: {
          tenantId,
          menuItemId,
          alias: trimmed,
          normalizedAlias,
          language: 'te-en',
          source: CafeMenuItemAliasSource.AI_GENERATED,
          status: CafeMenuItemAliasStatus.APPROVED,
        },
      });
      return true;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return false;
      }
      throw e;
    }
  }
}
