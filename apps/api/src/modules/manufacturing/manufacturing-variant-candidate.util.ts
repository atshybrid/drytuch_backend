import type { PrismaService } from '../../common/prisma/prisma.service';

/** Map branch/child catalog SKUs (e.g. FG-*-TS-*) to plant FG SKUs sharing stock. */
export function factorySkuAliases(sku: string | null | undefined): string[] {
  if (!sku?.trim()) return [];
  const s = sku.trim();
  const out = new Set<string>([s]);
  if (s.includes('-TS-')) out.add(s.replace('-TS-', '-'));
  if (s.includes('-KA-')) out.add(s.replace('-KA-', '-'));
  return [...out];
}

/**
 * Branch/outlet variant id → all tenant variant IDs that may represent the same FG (plant bill vs clone).
 */
export async function buildVariantCandidateMap(
  prisma: PrismaService,
  tenantId: string,
  variantIds: string[],
): Promise<Map<string, string[]>> {
  const unique = [...new Set(variantIds.filter(Boolean))];
  const result = new Map<string, string[]>();
  if (!unique.length) return result;

  const variants = await prisma.tenantProductVariant.findMany({
    where: { tenantId, id: { in: unique }, deletedAt: null },
    select: {
      id: true,
      sku: true,
      variantName: true,
      tenantProduct: { select: { name: true } },
    },
  });

  const aliasSkus = new Set<string>();
  const aliasesById = new Map<string, string[]>();
  for (const v of variants) {
    const aliases = factorySkuAliases(v.sku);
    aliasesById.set(v.id, aliases);
    for (const a of aliases) aliasSkus.add(a);
  }

  const poolVariants = aliasSkus.size
    ? await prisma.tenantProductVariant.findMany({
        where: { tenantId, sku: { in: [...aliasSkus] }, deletedAt: null },
        select: { id: true, sku: true },
      })
    : [];
  const idsBySku = new Map<string, string[]>();
  for (const pv of poolVariants) {
    if (!pv.sku) continue;
    const list = idsBySku.get(pv.sku) ?? [];
    list.push(pv.id);
    idsBySku.set(pv.sku, list);
  }

  const variantById = new Map(variants.map((v) => [v.id, v]));

  for (const id of unique) {
    const ordered = new Set<string>([id]);
    for (const sku of aliasesById.get(id) ?? []) {
      for (const cid of idsBySku.get(sku) ?? []) ordered.add(cid);
    }
    result.set(id, [...ordered]);
  }

  // Same product + pack label across different variant rows (child PO vs plant bill).
  const norm = (s: string | null | undefined) =>
    (s ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  for (const a of unique) {
    const va = variantById.get(a);
    if (!va) continue;
    const keyA = `${norm(va.tenantProduct?.name)}::${norm(va.variantName)}`;
    if (!keyA || keyA === '::') continue;
    for (const b of unique) {
      if (a === b) continue;
      const vb = variantById.get(b);
      if (!vb) continue;
      const keyB = `${norm(vb.tenantProduct?.name)}::${norm(vb.variantName)}`;
      if (keyA === keyB) {
        const listA = new Set(result.get(a) ?? [a]);
        listA.add(b);
        result.set(a, [...listA]);
        const listB = new Set(result.get(b) ?? [b]);
        listB.add(a);
        result.set(b, [...listB]);
      }
    }
  }

  return result;
}

/** Pick the IC-PO line variant id for a bill line (plant FG id vs child catalog clone). */
export function resolveBillVariantToPoVariant(
  candidateMap: Map<string, string[]>,
  billVariantId: string,
  poVariantIds: string[],
): string | null {
  if (poVariantIds.includes(billVariantId)) return billVariantId;
  const poSet = new Set(poVariantIds);
  const billCands = candidateMap.get(billVariantId) ?? [billVariantId];
  for (const c of billCands) {
    if (poSet.has(c)) return c;
  }
  for (const poVid of poVariantIds) {
    const poCands = candidateMap.get(poVid) ?? [poVid];
    if (poCands.includes(billVariantId)) return poVid;
  }
  return null;
}