import type { PrismaService } from '../../common/prisma/prisma.service';

type ProfileRow = {
  tenantProductId: string;
  honeyVariety: string | null;
  categoryLabel: string | null;
};

type BomRow = {
  id: string;
  finishedProductId: string;
  lines: Array<{ componentProductId: string }>;
};

type SpecRow = {
  bomId: string;
  rawHoneyName: string | null;
};

function norm(s?: string | null) {
  return s?.trim().toLowerCase() ?? '';
}

/** Tank-fill honey RM — must not be consumed as a BOM packaging line. */
export function isBulkHoneyProductRef(name: string, code: string) {
  const text = `${code} ${name}`.toLowerCase();
  const upper = code.toUpperCase();
  if (/\b(label|sticker|cap|lid|jar|bottle|carton)\b/.test(text) && !/\b(raw|bulk|natural|wild)\b/.test(text)) {
    return false;
  }
  if (upper === 'RM-HONEY' || upper.startsWith('RM-HONEY-')) return true;
  if (upper.startsWith('RM-CAN-') && /\bhoney\b/.test(text)) return true;
  if (!/\bhoney\b/.test(text)) return false;
  return (
    /\braw\b/.test(text) ||
    /\bbulk\b/.test(text) ||
    /\bnatural\b/.test(text) ||
    /\bwild\b/.test(text) ||
    /\bforest\b/.test(text) ||
    (upper.startsWith('RM-') && !/\b(label|jar|bottle|cap|sticker)\b/.test(text))
  );
}

function varietyKey(p?: ProfileRow | null) {
  if (!p) return '';
  return norm(p.honeyVariety) || norm(p.categoryLabel);
}

export type HoneyLinkContext = {
  profileByProductId: Map<string, ProfileRow>;
  boms: BomRow[];
  specByBomId: Map<string, SpecRow>;
  productNameById: Map<string, string>;
  brandIdByProductId: Map<string, string | null>;
  brandNameByProductId: Map<string, string | null>;
};

export async function loadHoneyLinkContext(
  prisma: PrismaService,
  tenantId: string,
): Promise<HoneyLinkContext> {
  const [profiles, boms, specs, products] = await Promise.all([
    prisma.manufactureProductProfile.findMany({
      where: { tenantId },
      select: { tenantProductId: true, honeyVariety: true, categoryLabel: true },
    }),
    prisma.manufactureBom.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        finishedProductId: true,
        lines: { select: { componentProductId: true } },
      },
    }),
    prisma.manufactureHoneyBomSpec.findMany({
      where: { tenantId },
      select: { bomId: true, rawHoneyName: true },
    }),
    prisma.tenantProduct.findMany({
      where: { tenantId, deletedAt: null },
      select: {
        id: true,
        name: true,
        tenantBrandId: true,
        tenantBrand: { select: { id: true, name: true } },
      },
    }),
  ]);

  return {
    profileByProductId: new Map(profiles.map((p) => [p.tenantProductId, p])),
    boms,
    specByBomId: new Map(specs.map((s) => [s.bomId, s])),
    productNameById: new Map(products.map((p) => [p.id, p.name])),
    brandIdByProductId: new Map(
      products.map((p) => [p.id, p.tenantBrandId ?? p.tenantBrand?.id ?? null]),
    ),
    brandNameByProductId: new Map(
      products.map((p) => [p.id, p.tenantBrand?.name ?? null]),
    ),
  };
}

/** Finished goods that share honey variety / category with the anchor FG. */
export function relatedFinishedProductIds(
  ctx: HoneyLinkContext,
  finishedProductId: string,
): Set<string> {
  const anchor = ctx.profileByProductId.get(finishedProductId);
  const key = varietyKey(anchor);
  const ids = new Set<string>([finishedProductId]);
  if (!key) return ids;

  for (const [productId, profile] of ctx.profileByProductId) {
    if (varietyKey(profile) === key) ids.add(productId);
  }
  return ids;
}

export function rawProductIdsForFinishedProduct(
  ctx: HoneyLinkContext,
  finishedProductId: string,
): Set<string> {
  const rawIds = new Set<string>();
  const fgIds = relatedFinishedProductIds(ctx, finishedProductId);

  for (const bom of ctx.boms) {
    if (!fgIds.has(bom.finishedProductId)) continue;
    for (const line of bom.lines) rawIds.add(line.componentProductId);
    const spec = ctx.specByBomId.get(bom.id);
    if (spec?.rawHoneyName) {
      const target = norm(spec.rawHoneyName);
      for (const [productId, name] of ctx.productNameById) {
        if (norm(name).includes(target) || target.includes(norm(name))) {
          rawIds.add(productId);
        }
      }
    }
  }
  return rawIds;
}

export function canMatchesFinishedProduct(
  can: { productId: string; honeyTypeName?: string | null },
  finishedProductId: string,
  ctx: HoneyLinkContext,
): boolean {
  const fgBrandId = ctx.brandIdByProductId.get(finishedProductId) ?? null;
  const canBrandId = ctx.brandIdByProductId.get(can.productId) ?? null;
  if (fgBrandId && canBrandId && fgBrandId !== canBrandId) {
    return false;
  }

  const allowedRaw = rawProductIdsForFinishedProduct(ctx, finishedProductId);
  if (allowedRaw.has(can.productId)) return true;

  const fgProfile = ctx.profileByProductId.get(finishedProductId);
  const canProfile = ctx.profileByProductId.get(can.productId);
  const fgKey = varietyKey(fgProfile);
  const canKey = varietyKey(canProfile);
  if (fgKey && canKey && fgKey === canKey) return true;

  const canName = norm(can.honeyTypeName) || norm(ctx.productNameById.get(can.productId));
  if (!canName) return false;

  for (const bom of ctx.boms) {
    if (!relatedFinishedProductIds(ctx, finishedProductId).has(bom.finishedProductId)) continue;
    const spec = ctx.specByBomId.get(bom.id);
    const rawName = norm(spec?.rawHoneyName);
    if (rawName && (canName.includes(rawName) || rawName.includes(canName))) return true;
  }

  const fgName = norm(ctx.productNameById.get(finishedProductId));
  if (fgName && canName && (fgName.includes(canName) || canName.includes(fgName.split(' ')[0]))) {
    return true;
  }

  return false;
}

export function compatibleBomIdsForFinishedProduct(
  ctx: HoneyLinkContext,
  finishedProductId: string,
): string[] {
  const fgIds = relatedFinishedProductIds(ctx, finishedProductId);
  return ctx.boms.filter((b) => fgIds.has(b.finishedProductId)).map((b) => b.id);
}
