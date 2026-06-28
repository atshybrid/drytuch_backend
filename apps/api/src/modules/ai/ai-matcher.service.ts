import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  PurchaseDraft,
  SalesDraft,
  PurchaseLineDraft,
  SalesLineDraft,
  ProductMatchCandidate,
} from '@gumasta/types';

type VariantRow = {
  id: string;
  variantName: string;
  mrp: unknown;
  sellingPrice: unknown;
  barcode: string | null;
  tenantProduct: {
    id: string;
    name: string;
    searchAliases: string[];
    brand: { name: string } | null;
  };
  stockBalances: Array<{ quantityOnHand: unknown }>;
};

@Injectable()
export class AiMatcherService {
  constructor(private readonly prisma: PrismaService) {}

  async enrichPurchaseDraft(tenantId: string, draft: PurchaseDraft): Promise<PurchaseDraft> {
    const enrichedLines = await Promise.all(
      draft.lines.map((line) => this.matchProductLine(tenantId, line)),
    );

    let matchedVendorId: string | null = null;
    let matchedVendorName: string | null = null;

    if (draft.vendorGstin) {
      const byGst = await this.prisma.businessPartner.findFirst({
        where: { tenantId, deletedAt: null, gstin: draft.vendorGstin },
        select: { id: true, displayName: true },
      });
      if (byGst) {
        matchedVendorId = byGst.id;
        matchedVendorName = byGst.displayName;
      }
    }

    if (!matchedVendorId && draft.vendorName) {
      const byName = await this.prisma.businessPartner.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          OR: [
            { displayName: { contains: draft.vendorName, mode: 'insensitive' } },
            { legalName: { contains: draft.vendorName, mode: 'insensitive' } },
          ],
        },
        select: { id: true, displayName: true },
      });
      if (byName) {
        matchedVendorId = byName.id;
        matchedVendorName = byName.displayName;
      }
    }

    return {
      ...draft,
      lines: enrichedLines,
      matchedVendorId,
      matchedVendorName,
    };
  }

  async enrichSalesDraft(tenantId: string, draft: SalesDraft): Promise<SalesDraft> {
    const enrichedLines = (await Promise.all(
      draft.lines.map((line) => this.matchSalesLine(tenantId, line)),
    )) as SalesLineDraft[];

    let matchedCustomerId: string | null = null;
    let matchedCustomerName: string | null = null;

    if (draft.customerName) {
      const customer = await this.prisma.businessPartner.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          roles: { some: { role: 'CUSTOMER' } },
          OR: [
            { displayName: { contains: draft.customerName, mode: 'insensitive' } },
            { legalName: { contains: draft.customerName, mode: 'insensitive' } },
          ],
        },
        select: { id: true, displayName: true },
      });
      if (customer) {
        matchedCustomerId = customer.id;
        matchedCustomerName = customer.displayName;
      }
    }

    const ambiguousLineCount = enrichedLines.filter((l) => l.matchStatus === 'AMBIGUOUS').length;

    return {
      ...draft,
      lines: enrichedLines,
      matchedCustomerId,
      matchedCustomerName,
      needsResolution: ambiguousLineCount > 0,
      ambiguousLineCount,
    };
  }

  async resolveProducts(tenantId: string, query: string, limit = 8): Promise<ProductMatchCandidate[]> {
    const { candidates } = await this.findCandidates(tenantId, query);
    return candidates.slice(0, limit);
  }

  async learnAlias(
    tenantId: string,
    productId: string,
    alias: string,
    variantId?: string,
  ): Promise<{ productId: string; searchAliases: string[]; variantId?: string }> {
    const normalized = alias.trim();
    if (!normalized) {
      return { productId, searchAliases: [] };
    }

    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
      select: { id: true, searchAliases: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const lower = normalized.toLowerCase();
    const existing = product.searchAliases ?? [];
    if (existing.some((a) => a.toLowerCase() === lower)) {
      return { productId, searchAliases: existing, variantId };
    }

    const searchAliases = [...existing, normalized];
    await this.prisma.tenantProduct.update({
      where: { id: productId },
      data: { searchAliases },
    });

    return { productId, searchAliases, variantId };
  }

  private async matchSalesLine(tenantId: string, line: SalesLineDraft): Promise<SalesLineDraft> {
    const spoken = line.spokenProductName?.trim() || line.productName?.trim() || '';

    if (line.catalogVariantId) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: line.catalogVariantId, tenantId, deletedAt: null },
        include: this.variantInclude(),
      });
      if (variant) {
        return this.toConfirmedLine(
          { ...line, spokenProductName: spoken || line.productName },
          variant,
          0.92,
          'ai_catalog',
        );
      }
    }

    if (line.ambiguousVariantIds?.length) {
      const variants = await this.prisma.tenantProductVariant.findMany({
        where: { id: { in: line.ambiguousVariantIds }, tenantId, deletedAt: null },
        include: this.variantInclude(),
      });
      if (variants.length === 1) {
        return this.toConfirmedLine(
          { ...line, spokenProductName: spoken || line.productName },
          variants[0],
          0.9,
          'ai_catalog',
        );
      }
      if (variants.length >= 2) {
        const candidates = variants.map((v) => this.variantToCandidate(v, 0.85, 'ai_catalog'));
        return {
          ...line,
          spokenProductName: spoken || line.productName,
          matchStatus: 'AMBIGUOUS',
          matchConfidence: 0.85,
          needsUserSelection: true,
          matchedVariantId: null,
          matchedProductName: null,
          candidates,
        };
      }
    }

    const barcode = line.barcode;

    if (barcode) {
      const byBarcode = await this.prisma.tenantProductVariant.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          OR: [{ barcode }, { cartonBarcode: barcode }],
        },
        include: this.variantInclude(),
      });
      if (byBarcode) {
        return this.toConfirmedLine(line, byBarcode, 0.95, 'barcode');
      }
    }

    const { candidates, best } = await this.findCandidates(tenantId, spoken);

    if (!candidates.length) {
      return {
        ...line,
        spokenProductName: spoken,
        matchStatus: 'UNMATCHED',
        matchConfidence: 0,
        needsUserSelection: true,
        candidates: [],
      };
    }

    if (candidates.length === 1 || (best && best.matchScore >= 0.85)) {
      const pick = best ?? candidates[0];
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: pick.variantId, tenantId },
        include: this.variantInclude(),
      });
      if (variant) {
        return this.toConfirmedLine(line, variant, pick.matchScore, pick.matchedVia);
      }
    }

    const top = candidates.slice(0, 5);
    const topScore = top[0]?.matchScore ?? 0;
    const secondScore = top[1]?.matchScore ?? 0;
    const isAmbiguous = top.length > 1 && topScore - secondScore < 0.15;

    if (isAmbiguous) {
      return {
        ...line,
        spokenProductName: spoken,
        matchStatus: 'AMBIGUOUS',
        matchConfidence: topScore,
        needsUserSelection: true,
        matchedVariantId: null,
        matchedProductName: null,
        candidates: top,
      };
    }

    const variant = await this.prisma.tenantProductVariant.findFirst({
      where: { id: top[0].variantId, tenantId },
      include: this.variantInclude(),
    });
    if (variant) {
      return this.toConfirmedLine(line, variant, top[0].matchScore, top[0].matchedVia);
    }

    return {
      ...line,
      spokenProductName: spoken,
      matchStatus: 'UNMATCHED',
      matchConfidence: 0,
      needsUserSelection: true,
      candidates: top,
    };
  }

  private async matchProductLine(
    tenantId: string,
    line: PurchaseLineDraft | SalesLineDraft,
  ): Promise<PurchaseLineDraft | SalesLineDraft> {
    return this.matchSalesLine(tenantId, line as SalesLineDraft);
  }

  private variantInclude() {
    return {
      tenantProduct: {
        select: {
          id: true,
          name: true,
          searchAliases: true,
          brand: { select: { name: true } },
        },
      },
      stockBalances: { where: { quantityOnHand: { gt: 0 } }, take: 1 },
    };
  }

  private variantToCandidate(
    variant: VariantRow,
    score: number,
    matchedVia?: string,
  ): ProductMatchCandidate {
    const displayName = `${variant.tenantProduct.name} ${variant.variantName}`.trim();
    const stockQty = variant.stockBalances.reduce(
      (sum, b) => sum + Number(b.quantityOnHand),
      0,
    );
    return {
      variantId: variant.id,
      productId: variant.tenantProduct.id,
      displayName,
      brandName: variant.tenantProduct.brand?.name ?? null,
      sellingPrice: variant.sellingPrice ? Number(variant.sellingPrice) : null,
      mrp: variant.mrp ? Number(variant.mrp) : null,
      stockQty,
      matchScore: score,
      matchedVia,
    };
  }

  private toConfirmedLine(
    line: SalesLineDraft,
    variant: VariantRow,
    score: number,
    matchedVia?: string,
  ): SalesLineDraft {
    return {
      ...line,
      spokenProductName: line.spokenProductName || line.productName,
      matchedVariantId: variant.id,
      matchedProductName: `${variant.tenantProduct.name} ${variant.variantName}`.trim(),
      matchConfidence: score,
      matchStatus: 'CONFIRMED',
      needsUserSelection: false,
      mrp: variant.mrp ? Number(variant.mrp) : null,
      sellingPrice: variant.sellingPrice ? Number(variant.sellingPrice) : line.sellingPrice ?? null,
      rate: line.rate ?? (variant.sellingPrice ? Number(variant.sellingPrice) : null),
      candidates: [this.variantToCandidate(variant, score, matchedVia)],
    };
  }

  private async findCandidates(tenantId: string, spoken: string) {
    const query = spoken.trim().toLowerCase();
    if (!query) {
      return { candidates: [] as ProductMatchCandidate[], best: null as ProductMatchCandidate | null };
    }

    const terms = query.split(/\s+/).filter((t) => t.length >= 2);

    const variants = await this.prisma.tenantProductVariant.findMany({
      where: {
        tenantId,
        deletedAt: null,
        isActive: true,
        tenantProduct: { deletedAt: null, isActive: true },
      },
      include: this.variantInclude(),
      take: 200,
    });

    const scored: ProductMatchCandidate[] = [];

    for (const v of variants) {
      const displayName = `${v.tenantProduct.name} ${v.variantName}`.trim();
      const aliases = v.tenantProduct.searchAliases ?? [];
      const brandName = v.tenantProduct.brand?.name ?? '';

      let score = 0;
      let matchedVia = 'name';

      const nameLower = displayName.toLowerCase();
      const productLower = v.tenantProduct.name.toLowerCase();

      if (nameLower === query || productLower === query) {
        score = 1;
        matchedVia = 'exact_name';
      } else if (aliases.some((a) => a.toLowerCase() === query)) {
        score = 0.98;
        matchedVia = 'exact_alias';
      } else if (nameLower.includes(query) || productLower.includes(query)) {
        score = 0.82;
        matchedVia = 'partial_name';
      } else if (aliases.some((a) => a.toLowerCase().includes(query) || query.includes(a.toLowerCase()))) {
        score = 0.88;
        matchedVia = 'alias';
      } else if (terms.length > 0) {
        const haystack = [nameLower, productLower, brandName.toLowerCase(), ...aliases.map((a) => a.toLowerCase())].join(
          ' ',
        );
        const hits = terms.filter((t) => haystack.includes(t)).length;
        if (hits === terms.length) {
          score = 0.75 + hits * 0.03;
          matchedVia = 'token_match';
        } else if (hits > 0) {
          score = 0.45 + (hits / terms.length) * 0.25;
          matchedVia = 'partial_token';
        }
      }

      if (score >= 0.4) {
        const stockQty = v.stockBalances.reduce((sum, b) => sum + Number(b.quantityOnHand), 0);
        scored.push({
          variantId: v.id,
          productId: v.tenantProduct.id,
          displayName,
          brandName: brandName || null,
          sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : null,
          mrp: v.mrp ? Number(v.mrp) : null,
          stockQty,
          matchScore: Math.min(score, 1),
          matchedVia,
        });
      }
    }

    scored.sort((a, b) => b.matchScore - a.matchScore);
    const candidates = scored.slice(0, 8);
    return { candidates, best: candidates[0] ?? null };
  }
}
