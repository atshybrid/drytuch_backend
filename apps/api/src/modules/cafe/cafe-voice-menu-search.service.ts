import { Injectable, Logger } from '@nestjs/common';
import { CafeMenuItemAliasSource, CafeMenuItemAliasStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeAliasForSearch } from './cafe-voice-normalize.util';
import {
  CAFE_VOICE_CATALOG_MAX,
  CafeMenuMatchCandidate,
  searchCafeMenuCandidates,
} from './cafe-voice-menu-match.util';
import { parseVoiceProductPhrase } from './cafe-voice-phrase.util';
import { normalizeVoiceMenuCompact, normalizeVoiceMenuText } from './cafe-voice-normalize.util';

export type CatalogSearchCandidate = {
  menuItemId: string;
  name: string;
  price: number;
  matchScore: number;
  categoryName?: string | null;
};

@Injectable()
export class CafeVoiceMenuSearchService {
  private readonly logger = new Logger(CafeVoiceMenuSearchService.name);

  constructor(private readonly prisma: PrismaService) {}

  async searchCatalog(
    tenantId: string,
    rawQuery: string,
    limit = CAFE_VOICE_CATALOG_MAX,
  ): Promise<{ query: string; productQuery: string; candidates: CatalogSearchCandidate[] }> {
    const parsed = parseVoiceProductPhrase(rawQuery);
    const productQuery = parsed.productText;
    const norm = normalizeVoiceMenuText(productQuery);
    const compact = normalizeVoiceMenuCompact(productQuery);

    const prefilter = await this.prisma.cafeMenuItem.findMany({
      where: {
        tenantId,
        isActive: true,
        deletedAt: null,
        OR: [
          { name: { contains: productQuery.slice(0, 40), mode: 'insensitive' } },
          { slug: { contains: compact.slice(0, 40), mode: 'insensitive' } },
          {
            voiceAliases: {
              some: {
                tenantId,
                status: 'APPROVED',
                OR: [
                  { normalizedAlias: { contains: norm.slice(0, 60) } },
                  { alias: { contains: productQuery.slice(0, 40), mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      },
      take: 80,
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        isActive: true,
        deletedAt: true,
        category: { select: { name: true } },
      },
    });

    const menuIds = prefilter.map((m) => m.id);
    const aliases = menuIds.length
      ? await this.prisma.cafeMenuItemAlias.findMany({
          where: { tenantId, menuItemId: { in: menuIds }, status: 'APPROVED' },
          select: { id: true, menuItemId: true, normalizedAlias: true, status: true },
        })
      : [];

    const menuRows = prefilter.map((m) => ({
      id: m.id,
      name: m.name,
      slug: m.slug,
      isActive: m.isActive,
      deletedAt: m.deletedAt,
      price: Number(m.price),
      categoryName: m.category?.name ?? null,
    }));

    const match = searchCafeMenuCandidates(productQuery, menuRows, aliases, limit);
    const candidates = match.candidates.map((c) => this.toCatalogCandidate(c, menuRows));

    return { query: rawQuery, productQuery, candidates };
  }

  async resolveProduct(
    tenantId: string,
    spokenName: string,
    limit = CAFE_VOICE_CATALOG_MAX,
  ) {
    const parsed = parseVoiceProductPhrase(spokenName);
    const { candidates, ...rest } = await this.searchCatalog(tenantId, parsed.productText, limit);
    const match = searchCafeMenuCandidates(
      parsed.productText,
      candidates.map((c) => ({
        id: c.menuItemId,
        name: c.name,
        slug: '',
        isActive: true,
        deletedAt: null,
        price: c.price,
      })),
      [],
      limit,
    );
    return { parsed, ...rest, match };
  }

  /** Load menu slice + aliases for in-transaction resolve (prefiltered). */
  async loadMenuBundleForResolve(tenantId: string, productQuery: string) {
    const norm = normalizeVoiceMenuText(productQuery);
    const compact = normalizeVoiceMenuCompact(productQuery);
    const items = await this.prisma.cafeMenuItem.findMany({
      where: {
        tenantId,
        deletedAt: null,
        isActive: true,
        OR: [
          { name: { contains: productQuery.slice(0, 40), mode: 'insensitive' } },
          { slug: { contains: compact.slice(0, 40), mode: 'insensitive' } },
          norm.length >= 2
            ? { name: { contains: norm.slice(0, 20), mode: 'insensitive' } }
            : { id: { equals: '00000000-0000-0000-0000-000000000000' } },
        ],
      },
      take: 100,
      select: { id: true, name: true, slug: true, isActive: true, deletedAt: true },
    });

    const ids = items.map((i) => i.id);
    const aliases = ids.length
      ? await this.prisma.cafeMenuItemAlias.findMany({
          where: { tenantId, menuItemId: { in: ids } },
          select: { id: true, menuItemId: true, normalizedAlias: true, status: true },
        })
      : [];

    if (items.length < 5 && norm.length >= 2) {
      const extra = await this.prisma.cafeMenuItem.findMany({
        where: { tenantId, deletedAt: null, isActive: true },
        take: 200,
        select: { id: true, name: true, slug: true, isActive: true, deletedAt: true },
      });
      const seen = new Set(items.map((i) => i.id));
      for (const row of extra) {
        if (!seen.has(row.id)) items.push(row);
      }
      const extraIds = extra.map((e) => e.id);
      const moreAliases = await this.prisma.cafeMenuItemAlias.findMany({
        where: { tenantId, menuItemId: { in: extraIds } },
        select: { id: true, menuItemId: true, normalizedAlias: true, status: true },
      });
      for (const a of moreAliases) {
        if (!aliases.some((x) => x.id === a.id)) aliases.push(a);
      }
    }

    return { items, aliases };
  }

  private toCatalogCandidate(
    c: CafeMenuMatchCandidate,
    menu: Array<{ id: string; name: string; price?: number; categoryName?: string | null }>,
  ): CatalogSearchCandidate {
    const row = menu.find((m) => m.id === c.menuItemId);
    return {
      menuItemId: c.menuItemId,
      name: c.name,
      price: row?.price ?? 0,
      matchScore: Math.round(c.score * 1000) / 1000,
      categoryName: row?.categoryName ?? null,
    };
  }

  bumpAliasUsage(aliasId: string | undefined) {
    if (!aliasId) return;
    void this.prisma.cafeMenuItemAlias
      .update({
        where: { id: aliasId },
        data: { usageCount: { increment: 1 } },
      })
      .catch(() => undefined);
  }

  /** After a confident voice match, remember the spoken phrase for faster next time. */
  learnSpokenAlias(tenantId: string, menuItemId: string, spoken: string) {
    const alias = spoken.trim();
    const normalizedAlias = normalizeAliasForSearch(alias);
    if (!normalizedAlias || normalizedAlias.length < 2) return;
    void (async () => {
      const existing = await this.prisma.cafeMenuItemAlias.findFirst({
        where: { tenantId, menuItemId, normalizedAlias },
      });
      if (existing) {
        await this.prisma.cafeMenuItemAlias.update({
          where: { id: existing.id },
          data: { usageCount: { increment: 1 } },
        });
        return;
      }
      const item = await this.prisma.cafeMenuItem.findFirst({
        where: { id: menuItemId, tenantId, deletedAt: null },
        select: { name: true },
      });
      if (!item) return;
      const compactSpoken = normalizeVoiceMenuCompact(alias);
      const compactName = normalizeVoiceMenuCompact(item.name);
      if (!compactSpoken || compactSpoken === compactName) return;
      await this.prisma.cafeMenuItemAlias.create({
        data: {
          tenantId,
          menuItemId,
          alias,
          normalizedAlias,
          language: 'te-en',
          source: CafeMenuItemAliasSource.SYSTEM_LEARNED,
          status: CafeMenuItemAliasStatus.APPROVED,
          usageCount: 1,
        },
      });
    })().catch((e) => this.logger.warn(`learnSpokenAlias: ${String(e)}`));
  }
}
