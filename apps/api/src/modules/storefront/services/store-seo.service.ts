import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { mapProduct, stripMarkdownMarks, truncatePrismaText } from '../utils/storefront.utils';
import { StorefrontTenantService } from './storefront-tenant.service';

export type SeoPack = {
  description: string;
  metaTitle: string;
  metaDescription: string;
  seoKeywords: string[];
  tags: string[];
  source: 'gemini' | 'template';
};

type ProductContext = {
  name: string;
  description: string | null;
  weight: unknown;
  unit: string | null;
  category: { name: string };
};

type StoreTone = 'home-decor' | 'dried-foods' | 'farm-mill' | 'generic';

/** gemini-2.0-flash was shut down 2026-06-01 — never use as default. */
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_MODEL_FALLBACKS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
const RETIRED_GEMINI_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-lite-001',
]);

/** Extract first JSON object from Gemini / markdown responses. */
function parseGeminiJson(text: string): Record<string, unknown> | null {
  const stripped = text.replace(/```json|```/gi, '').trim();
  try {
    return JSON.parse(stripped) as Record<string, unknown>;
  } catch {
    const match = stripped.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

@Injectable()
export class StoreSeoService {
  private readonly logger = new Logger(StoreSeoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
    private readonly config: ConfigService,
  ) {}

  async generateForProduct(productId: string, apply = true) {
    const tenantId = await this.tenant.getTenantId();
    const product = await this.prisma.storeProduct.findFirst({
      where: { id: productId, tenantId },
      include: { category: { select: { id: true, name: true, slug: true } } },
    });
    if (!product) throw new NotFoundException('Product not found');

    const { brand, tone, website } = await this.brandTone(tenantId);
    const pack = this.enforceBrand(
      (await this.tryGemini(product, brand, tone, website)) ??
        this.templatePack(product, brand, tone),
      brand,
    );

    if (apply) {
      const updated = await this.prisma.storeProduct.update({
        where: { id: productId },
        data: {
          description: pack.description,
          metaTitle: pack.metaTitle.slice(0, 70),
          metaDescription: pack.metaDescription.slice(0, 180),
          seoKeywords: pack.seoKeywords,
          tags: pack.tags,
        },
        include: { category: { select: { id: true, name: true, slug: true } } },
      });
      return { seo: pack, product: mapProduct(updated) };
    }

    return { seo: pack, product: mapProduct(product) };
  }

  /** Draft / new product — no DB id required. Fills description + SEO fields. */
  async generateFromDraft(dto: {
    name: string;
    categoryName?: string;
    categoryId?: string;
    description?: string;
    weight?: number;
    unit?: string;
  }) {
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Product name is required');

    const tenantId = await this.tenant.getTenantId();
    let categoryName = dto.categoryName?.trim() || '';
    if (!categoryName && dto.categoryId) {
      const cat = await this.prisma.storeCategory.findFirst({
        where: { id: dto.categoryId, tenantId },
        select: { name: true },
      });
      categoryName = cat?.name ?? 'General';
    }
    if (!categoryName) categoryName = 'General';

    const { brand, tone, website } = await this.brandTone(tenantId);
    const ctx: ProductContext = {
      name,
      description: dto.description?.trim() || null,
      weight: dto.weight ?? null,
      unit: dto.unit ?? null,
      category: { name: categoryName },
    };

    const pack = this.enforceBrand(
      (await this.tryGemini(ctx, brand, tone, website)) ??
        this.templatePack(ctx, brand, tone),
      brand,
    );

    return { seo: pack };
  }

  async generateForCategory(categoryId: string, apply = true) {
    const tenantId = await this.tenant.getTenantId();
    const category = await this.prisma.storeCategory.findFirst({
      where: { id: categoryId, tenantId },
      include: { parent: { select: { name: true } } },
    });
    if (!category) throw new NotFoundException('Category not found');

    const { brand, tone, website } = await this.brandTone(tenantId);
    const isSub = Boolean(category.parentId);
    const parentName = category.parent?.name ?? null;
    const pack = this.enforceBrand(
      (await this.tryGeminiCategory(
        category.name,
        parentName,
        isSub,
        brand,
        tone,
        website,
      )) ?? this.templateCategoryPack(category.name, parentName, isSub, brand, tone),
      brand,
    );

    if (apply) {
      const updated = await this.prisma.storeCategory.update({
        where: { id: categoryId },
        data: {
          description: pack.description,
          metaTitle: pack.metaTitle.slice(0, 70),
          metaDescription: pack.metaDescription.slice(0, 180),
          seoKeywords: pack.seoKeywords,
        },
      });
      return {
        seo: pack,
        category: {
          id: updated.id,
          name: updated.name,
          slug: updated.slug,
          description: updated.description,
          metaTitle: updated.metaTitle,
          metaDescription: updated.metaDescription,
          seoKeywords: pack.seoKeywords,
          parentId: updated.parentId,
        },
      };
    }

    return { seo: pack, category };
  }

  /** Bulk AI SEO for active products missing keywords (max 40 per run). */
  async generateMissingProductSeo(limit = 40) {
    const tenantId = await this.tenant.getTenantId();
    const { brand } = await this.brandTone(tenantId);
    const scrubForeignBrand = !/drytuch/i.test(brand);

    const products = await this.prisma.storeProduct.findMany({
      where: {
        tenantId,
        active: true,
        OR: [
          { metaTitle: null },
          { metaDescription: null },
          ...(scrubForeignBrand
            ? [{ metaTitle: { contains: 'DryTuch', mode: 'insensitive' as const } }]
            : []),
        ],
      },
      select: { id: true, name: true },
      take: Math.min(limit, 40),
      orderBy: { updatedAt: 'asc' },
    });

    const results: Array<{ id: string; name: string; ok: boolean }> = [];
    for (const p of products) {
      try {
        await this.generateForProduct(p.id, true);
        results.push({ id: p.id, name: p.name, ok: true });
      } catch {
        results.push({ id: p.id, name: p.name, ok: false });
      }
    }
    return { processed: results.length, results };
  }

  /** Ensure AI/template never leaks another tenant brand into copy. */
  private enforceBrand(pack: SeoPack, brand: string): SeoPack {
    const scrub = (s: string) => {
      if (!s) return '';
      s = stripMarkdownMarks(s);
      if (/drytuch/i.test(brand)) return s;
      return s
        .replace(/\bDryTuch\b/gi, brand)
        .replace(/\bdrytuch\b/gi, brand.toLowerCase());
    };
    return {
      ...pack,
      description: scrub(pack.description ?? ''),
      metaTitle: truncatePrismaText(scrub(pack.metaTitle ?? ''), 70),
      metaDescription: truncatePrismaText(scrub(pack.metaDescription ?? ''), 180),
      seoKeywords: (pack.seoKeywords ?? []).map(scrub),
      tags: (pack.tags ?? []).map(scrub),
    };
  }

  private geminiModels(): string[] {
    const configured = this.config.get<string>('GEMINI_MODEL')?.trim();
    const models: string[] = [];
    if (configured && !RETIRED_GEMINI_MODELS.has(configured)) {
      models.push(configured);
    }
    for (const model of GEMINI_MODEL_FALLBACKS) {
      if (!models.includes(model)) models.push(model);
    }
    return models.length ? models : [DEFAULT_GEMINI_MODEL];
  }

  private async geminiGenerateText(
    prompt: string,
    opts: { temperature?: number; maxOutputTokens?: number; label?: string } = {},
  ): Promise<string | null> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) {
      this.logger.warn('GEMINI_API_KEY missing — using template copy');
      return null;
    }

    const label = opts.label ?? 'SEO';
    for (const model of this.geminiModels()) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: opts.temperature ?? 0.65,
              maxOutputTokens: opts.maxOutputTokens ?? 1400,
            },
          }),
        });
        const raw = await res.text();
        if (!res.ok) {
          this.logger.warn(
            `Gemini ${label} ${model} HTTP ${res.status}: ${raw.slice(0, 240)}`,
          );
          continue;
        }
        const json = JSON.parse(raw) as {
          error?: { message?: string };
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        if (json.error) {
          this.logger.warn(
            `Gemini ${label} ${model}: ${json.error.message ?? 'API error'}`,
          );
          continue;
        }
        const text =
          json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ??
          '';
        if (text.trim()) return text;
        this.logger.warn(`Gemini ${label} ${model}: empty response`);
      } catch (e) {
        this.logger.warn(`Gemini ${label} ${model} failed: ${String(e)}`);
      }
    }
    return null;
  }

  private seoPackFromGeminiJson(
    parsed: Record<string, unknown>,
    requireDescription = true,
  ): SeoPack | null {
    const metaTitle = String(parsed.metaTitle ?? '').trim();
    const metaDescription = String(parsed.metaDescription ?? '').trim();
    const description = String(parsed.description ?? '').trim();
    if (!metaTitle || !metaDescription) return null;
    if (requireDescription && !description) return null;
    return {
      description,
      metaTitle: metaTitle.slice(0, 70),
      metaDescription: metaDescription.slice(0, 180),
      seoKeywords: Array.isArray(parsed.seoKeywords)
        ? parsed.seoKeywords.map(String).slice(0, 12)
        : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 8) : [],
      source: 'gemini',
    };
  }

  private templateCategoryPack(
    name: string,
    parentName: string | null,
    isSub: boolean,
    brand: string,
    tone: StoreTone,
  ): SeoPack {
    const scope = isSub && parentName ? `${parentName} › ${name}` : name;
    let description: string;
    if (tone === 'home-decor') {
      description = isSub
        ? `Explore ${name} in ${parentName} at ${brand} — handcrafted pieces curated for modern Indian homes.`
        : `Shop ${name} at ${brand}: handcrafted décor, thoughtfully made for warm, personal spaces.`;
    } else if (tone === 'dried-foods') {
      description = `Browse ${scope} from ${brand} — sun-dried quality, carefully packed for your kitchen.`;
    } else {
      description = `Shop ${scope} online at ${brand}.`;
    }
    const metaTitle = `${name} | ${brand}`.slice(0, 70);
    const metaDescription = `${description} Buy online with secure checkout.`
      .replace(/\s+/g, ' ')
      .slice(0, 175);
    const seoKeywords = [
      name.toLowerCase(),
      ...(parentName ? [parentName.toLowerCase()] : []),
      brand.toLowerCase(),
      tone === 'home-decor' ? 'home decor' : 'buy online',
      'india',
    ];
    return {
      description,
      metaTitle,
      metaDescription,
      seoKeywords,
      tags: [name, brand],
      source: 'template',
    };
  }

  private async tryGeminiCategory(
    name: string,
    parentName: string | null,
    isSub: boolean,
    brand: string,
    tone: StoreTone,
    website = '',
  ): Promise<SeoPack | null> {
    const expert =
      tone === 'home-decor'
        ? 'You write SEO for an Indian handcrafted home-décor ecommerce brand.'
        : tone === 'dried-foods'
          ? 'You write SEO for an Indian dried-foods D2C brand.'
          : 'You write ecommerce category SEO for an Indian online store.';
    const prompt = `${expert}
${this.brandRules(brand, website)}
Brand: ${brand}
Website: ${website || 'n/a'}
${isSub ? `Parent category: ${parentName}\nSubcategory` : 'Category'}: ${name}

Return ONLY valid JSON:
{
  "description": "2 short paragraphs for the category page (plain text)",
  "metaTitle": "under 60 chars — must include ${brand}",
  "metaDescription": "140-160 chars — must mention ${brand}",
  "seoKeywords": ["5-8 lowercase keywords"],
  "tags": ["3-5 tags"]
}`;

    const text = await this.geminiGenerateText(prompt, {
      temperature: 0.6,
      maxOutputTokens: 900,
      label: 'category SEO',
    });
    if (!text) return null;
    const parsed = parseGeminiJson(text);
    if (!parsed) {
      this.logger.warn('Category Gemini SEO: could not parse JSON');
      return null;
    }
    return this.seoPackFromGeminiJson(parsed, false);
  }

  private async brandTone(tenantId: string) {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: {
        storeName: true,
        storeSlug: true,
        brandName: true,
        customDomain: true,
        metaTitle: true,
        metaDescription: true,
      },
    });
    const brand = (settings?.brandName || settings?.storeName || 'Store').trim();
    const slug = (settings?.storeSlug || '').toLowerCase();
    const website = settings?.customDomain
      ? `https://${settings.customDomain.replace(/^https?:\/\//, '').split('/')[0]}`
      : slug
        ? `https://${slug}.gumasta.amoghnya.in`
        : '';
    let tone: StoreTone = 'generic';
    if (
      slug.includes('craft') ||
      slug.includes('decor') ||
      slug === 'nishcrafts'
    ) {
      tone = 'home-decor';
    } else if (slug === 'drytuch' || slug.includes('dry')) {
      tone = 'dried-foods';
    } else if (
      slug.includes('amragro') ||
      slug.includes('agro') ||
      slug.includes('farm') ||
      slug.includes('mill')
    ) {
      tone = 'farm-mill';
    }
    return {
      brand,
      tone,
      website,
      storeName: settings?.storeName || brand,
    };
  }

  private brandRules(brand: string, website: string) {
    return `CRITICAL BRAND RULES:
- This store brand name is exactly: "${brand}"
- Website: ${website || '(tenant storefront)'}
- Use ONLY this brand name in metaTitle, metaDescription, description, and tags.
- NEVER mention DryTuch, Gumasta, GlowSpa, or any other store brand.
- Do not invent a different brand.`;
  }

  private templatePack(
    product: ProductContext,
    brand: string,
    tone: StoreTone,
  ): SeoPack {
    const packSize =
      product.weight != null
        ? `${Number(product.weight)}${product.unit ?? ''}`
        : null;
    const cat = product.category.name;

    let base = product.description?.trim() || '';
    if (!base) {
      if (tone === 'home-decor') {
        base = `${product.name} is a handcrafted ${cat.toLowerCase()} piece from ${brand}. Designed to bring warmth and character to modern Indian homes — style it on a console, shelf, or living-room wall.`;
      } else if (tone === 'dried-foods') {
        base = `${product.name} is a premium sun-dried ${cat.toLowerCase()} product from ${brand}. Naturally dried, carefully packed, and ready for your kitchen.`;
      } else {
        base = `${product.name} from ${brand} — shop ${cat.toLowerCase()} online with careful packing and reliable delivery.`;
      }
    }

    const metaTitle = `${product.name}${packSize ? ` ${packSize}` : ''} | ${brand}`.slice(
      0,
      70,
    );
    const metaDescription =
      (tone === 'home-decor'
        ? `${product.name} — handcrafted ${cat.toLowerCase()} from ${brand}. ${base}`
        : `${product.name} — ${cat.toLowerCase()} from ${brand}. ${base}`
      )
        .replace(/\s+/g, ' ')
        .slice(0, 175);

    const keywords =
      tone === 'home-decor'
        ? [
            product.name.toLowerCase(),
            cat.toLowerCase(),
            'home decor',
            'handcrafted',
            brand.toLowerCase(),
            'buy online india',
          ]
        : [
            product.name.toLowerCase(),
            cat.toLowerCase(),
            'sun dried',
            'buy online',
            brand.toLowerCase(),
            'dried food india',
          ];

    return {
      description: base,
      metaTitle,
      metaDescription,
      seoKeywords: keywords,
      tags:
        tone === 'home-decor'
          ? [cat, 'Handcrafted', brand]
          : [cat, 'Sun Dried', brand],
      source: 'template',
    };
  }

  private async tryGemini(
    product: ProductContext,
    brand: string,
    tone: StoreTone,
    website = '',
  ): Promise<SeoPack | null> {
    const packSize =
      product.weight != null
        ? `${Number(product.weight)}${product.unit ?? ''}`
        : 'n/a';

    const expert =
      tone === 'home-decor'
        ? 'You are an ecommerce copywriter for an Indian handcrafted home-décor brand (wall art, lighting, textiles, planters). Write elevated, warm, lifestyle-focused copy. Do NOT mention sun-dried foods, pantry, or kitchen spices.'
        : tone === 'dried-foods'
          ? 'You are an ecommerce SEO expert for an Indian D2C dried-foods brand. Mention sun-dried / natural where relevant.'
          : 'You are an ecommerce SEO expert for an Indian online store.';

    const descHint =
      tone === 'home-decor'
        ? '2-3 short paragraphs for the product page (plain text, no HTML). Describe craft, material vibe, and where it looks beautiful at home.'
        : '2-3 warm, trustworthy product paragraphs for PDP (plain text, no HTML).';

    const prompt = `${expert}
${this.brandRules(brand, website)}
Brand: ${brand}
Website: ${website || 'n/a'}
Product: ${product.name}
Category: ${product.category.name}
Pack/size: ${packSize}
Existing description: ${product.description ?? '(none — write a full product description)'}

Return ONLY valid JSON (no markdown) with keys:
{
  "description": "${descHint}",
  "metaTitle": "SEO title under 60 chars, include product name and brand ${brand}",
  "metaDescription": "SEO meta description 140-160 chars, mention ${brand}, compelling CTA",
  "seoKeywords": ["5-8 lowercase keywords"],
  "tags": ["3-6 short shop tags"]
}`;

    const text = await this.geminiGenerateText(prompt, {
      temperature: 0.65,
      maxOutputTokens: 1400,
      label: 'product SEO',
    });
    if (!text) return null;
    const parsed = parseGeminiJson(text);
    if (!parsed) {
      this.logger.warn('Product Gemini SEO: could not parse JSON');
      return null;
    }
    return this.seoPackFromGeminiJson(parsed, true);
  }

  /**
   * AI estimate of package weight + L×W×H for Delhivery volumetric weight.
   */
  async generateDimensions(productId: string, apply = true) {
    const tenantId = await this.tenant.getTenantId();
    const product = await this.prisma.storeProduct.findFirst({
      where: { id: productId, tenantId },
      include: { category: { select: { name: true } } },
    });
    if (!product) throw new NotFoundException('Product not found');

    const { brand, tone } = await this.brandTone(tenantId);
    const pack =
      (await this.tryGeminiDimensions(product, brand, tone)) ??
      this.templateDimensions(product, tone);

    if (apply) {
      const updated = await this.prisma.storeProduct.update({
        where: { id: productId },
        data: {
          weight: pack.weight,
          unit: pack.unit,
          lengthCm: pack.lengthCm,
          widthCm: pack.widthCm,
          heightCm: pack.heightCm,
        },
        include: { category: { select: { id: true, name: true, slug: true } } },
      });
      return { dimensions: pack, product: mapProduct(updated) };
    }
    return { dimensions: pack, product: mapProduct(product as never) };
  }

  private templateDimensions(
    product: {
      name: string;
      weight: unknown;
      unit: string | null;
      category: { name: string };
    },
    tone: StoreTone,
  ) {
    if (tone === 'home-decor') {
      return {
        weight: 400,
        unit: 'g',
        lengthCm: 30,
        widthCm: 20,
        heightCm: 12,
        source: 'template' as const,
      };
    }
    if (tone === 'dried-foods') {
      return {
        weight: Number(product.weight) || 500,
        unit: product.unit || 'g',
        lengthCm: 22,
        widthCm: 15,
        heightCm: 8,
        source: 'template' as const,
      };
    }
    if (tone === 'farm-mill') {
      const w = Number(product.weight) || 250;
      return {
        weight: w,
        unit: product.unit || 'g',
        lengthCm: 18,
        widthCm: 12,
        heightCm: 6,
        source: 'template' as const,
      };
    }
    return {
      weight: Number(product.weight) || 300,
      unit: product.unit || 'g',
      lengthCm: 25,
      widthCm: 18,
      heightCm: 10,
      source: 'template' as const,
    };
  }

  private async tryGeminiDimensions(
    product: {
      name: string;
      description: string | null;
      weight: unknown;
      unit: string | null;
      category: { name: string };
    },
    brand: string,
    tone: StoreTone,
  ) {
    const hint =
      tone === 'home-decor'
        ? 'handcrafted home-décor (wall art, planters, textiles) — packed for courier'
        : tone === 'dried-foods'
          ? 'dried food pouch / jar for D2C courier'
          : tone === 'farm-mill'
            ? 'spice pouch or small agro SKU (100–500g) in corrugated box for Delhivery'
            : 'ecommerce parcel';

    const prompt = `You estimate courier package dimensions for Indian Delhivery B2C shipping.
Brand: ${brand}
Product: ${product.name}
Category: ${product.category.name}
Existing weight: ${product.weight ?? 'unknown'} ${product.unit ?? ''}
Type: ${hint}

Return ONLY JSON:
{
  "weight": number (dead weight of product+packaging),
  "unit": "g" or "kg",
  "lengthCm": number,
  "widthCm": number,
  "heightCm": number
}
Be realistic for a single retail unit in a corrugated box. Prefer grams for items under 1kg.`;

    const text = await this.geminiGenerateText(prompt, {
      temperature: 0.3,
      maxOutputTokens: 400,
      label: 'dimensions',
    });
    if (!text) return null;
    const parsed = parseGeminiJson(text);
    if (!parsed) return null;
    const weight = Number(parsed.weight);
    const lengthCm = Number(parsed.lengthCm);
    const widthCm = Number(parsed.widthCm);
    const heightCm = Number(parsed.heightCm);
    if (
      !Number.isFinite(weight) ||
      !Number.isFinite(lengthCm) ||
      !Number.isFinite(widthCm) ||
      !Number.isFinite(heightCm)
    ) {
      return null;
    }
    return {
      weight,
      unit: String(parsed.unit || 'g').toLowerCase().startsWith('kg') ? 'kg' : 'g',
      lengthCm,
      widthCm,
      heightCm,
      source: 'gemini' as const,
    };
  }
}
