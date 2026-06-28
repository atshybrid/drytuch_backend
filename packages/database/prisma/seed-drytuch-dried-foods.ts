/**
 * DryTuch dried foods — global catalog (GST 5%) + tenant import + storefront.
 * Categories: Dry Vegetables, Dry Fruits, Dry Mutton, Chicken, Fish
 * Variants: 500gm + 1kg per product (placeholder MRP — update later in app)
 *
 * Run: pnpm db:seed-drytuch-dried-foods
 * Requires: pnpm db:seed && pnpm db:seed-drytuch
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const TENANT_MOBILE = '9100100005';

type VariantSeed = {
  variantName: string;
  sku: string;
  barcode: string;
  netQuantity: number;
  mrp: number;
  sellingPrice: number;
  stockQty?: number;
};

type ProductSeed = {
  code: string;
  name: string;
  slug: string;
  categoryCode: string;
  hsnCode: string;
  description: string;
  searchAliases: string[];
  storeCategorySlug: string;
  featured?: boolean;
  variants: VariantSeed[];
};

const DRIED_CATEGORIES = [
  { code: 'DRIED_FOODS', name: 'Dried & Preserved Foods' },
  { code: 'DRY_VEGETABLES', name: 'Dry Vegetables', parent: 'DRIED_FOODS' },
  { code: 'DRY_FRUITS', name: 'Dry Fruits & Nuts', parent: 'DRIED_FOODS' },
  { code: 'DRY_MUTTON', name: 'Dry Mutton', parent: 'DRIED_FOODS' },
  { code: 'DRY_CHICKEN', name: 'Dry Chicken', parent: 'DRIED_FOODS' },
  { code: 'DRY_FISH', name: 'Dry Fish & Seafood', parent: 'DRIED_FOODS' },
];

/** Storefront category slugs (ecommerce.store_categories) */
const STORE_CATEGORIES = [
  {
    slug: 'dry-vegetables',
    name: 'Dry Vegetables',
    description: 'Naturally sun-dried vegetables',
    sortOrder: 1,
  },
  {
    slug: 'dry-fruits',
    name: 'Dry Fruits',
    description: 'Premium nuts and dried fruits',
    sortOrder: 2,
  },
  {
    slug: 'dry-meat',
    name: 'Dry Meat & Fish',
    description: 'Mutton, chicken and fish — traditionally dried',
    sortOrder: 3,
  },
];

const DRIED_PRODUCTS: ProductSeed[] = [
  // ── Dry Vegetables ──
  {
    code: 'DT-DRIED-TOMATO',
    name: 'Sun Dried Tomatoes',
    slug: 'sun-dried-tomatoes',
    categoryCode: 'DRY_VEGETABLES',
    storeCategorySlug: 'dry-vegetables',
    hsnCode: '07129090',
    description: 'Sun-dried tomatoes — intense flavour for curries and rice.',
    searchAliases: ['tomato dry', 'sun dried tomato', 'ఎండిన టమాటా'],
    variants: [
      { variantName: '500gm', sku: 'DT-TOM-500', barcode: '8906101001001', netQuantity: 0.5, mrp: 149, sellingPrice: 139, stockQty: 40 },
      { variantName: '1kg', sku: 'DT-TOM-1KG', barcode: '8906101001002', netQuantity: 1, mrp: 279, sellingPrice: 259, stockQty: 30 },
    ],
  },
  {
    code: 'DT-DRIED-METHI',
    name: 'Dried Methi Leaves',
    slug: 'dried-methi-leaves',
    categoryCode: 'DRY_VEGETABLES',
    storeCategorySlug: 'dry-vegetables',
    hsnCode: '07129090',
    description: 'Kasuri methi — aromatic dried fenugreek leaves.',
    searchAliases: ['kasuri methi', 'methi', 'మెంతి ఆకు'],
    variants: [
      { variantName: '500gm', sku: 'DT-METHI-500', barcode: '8906101002001', netQuantity: 0.5, mrp: 99, sellingPrice: 89, stockQty: 60 },
      { variantName: '1kg', sku: 'DT-METHI-1KG', barcode: '8906101002002', netQuantity: 1, mrp: 179, sellingPrice: 169, stockQty: 40 },
    ],
  },
  {
    code: 'DT-DRIED-BEANS',
    name: 'Dried Cluster Beans',
    slug: 'dried-cluster-beans',
    categoryCode: 'DRY_VEGETABLES',
    storeCategorySlug: 'dry-vegetables',
    hsnCode: '07129090',
    description: 'Goruchikkudu — sun-dried cluster beans.',
    searchAliases: ['cluster beans', 'goruchikkudu', 'గోరుచిక్కుడు'],
    variants: [
      { variantName: '500gm', sku: 'DT-BEAN-500', barcode: '8906101003001', netQuantity: 0.5, mrp: 119, sellingPrice: 109, stockQty: 35 },
      { variantName: '1kg', sku: 'DT-BEAN-1KG', barcode: '8906101003002', netQuantity: 1, mrp: 219, sellingPrice: 199, stockQty: 25 },
    ],
  },
  {
    code: 'DT-DRIED-ONION',
    name: 'Dried Onion Flakes',
    slug: 'dried-onion-flakes',
    categoryCode: 'DRY_VEGETABLES',
    storeCategorySlug: 'dry-vegetables',
    hsnCode: '07129090',
    description: 'Crispy dried onion flakes for biryani and snacks.',
    searchAliases: ['onion flakes', 'dry onion', 'ఉల్లి'],
    variants: [
      { variantName: '500gm', sku: 'DT-ONION-500', barcode: '8906101004001', netQuantity: 0.5, mrp: 129, sellingPrice: 119, stockQty: 50 },
      { variantName: '1kg', sku: 'DT-ONION-1KG', barcode: '8906101004002', netQuantity: 1, mrp: 239, sellingPrice: 219, stockQty: 30 },
    ],
  },
  // ── Dry Fruits ──
  {
    code: 'DT-ALMONDS',
    name: 'Premium Almonds',
    slug: 'premium-almonds',
    categoryCode: 'DRY_FRUITS',
    storeCategorySlug: 'dry-fruits',
    hsnCode: '08134020',
    description: 'California almonds — protein rich, naturally dried.',
    searchAliases: ['almonds', 'badam', 'బాదం'],
    featured: true,
    variants: [
      { variantName: '500gm', sku: 'DT-ALM-500', barcode: '8906102001001', netQuantity: 0.5, mrp: 349, sellingPrice: 329, stockQty: 80 },
      { variantName: '1kg', sku: 'DT-ALM-1KG', barcode: '8906102001002', netQuantity: 1, mrp: 679, sellingPrice: 649, stockQty: 50 },
    ],
  },
  {
    code: 'DT-WALNUTS',
    name: 'Kashmiri Walnuts',
    slug: 'kashmiri-walnuts',
    categoryCode: 'DRY_FRUITS',
    storeCategorySlug: 'dry-fruits',
    hsnCode: '08134020',
    description: 'Premium walnut kernels from Kashmir.',
    searchAliases: ['walnuts', 'akhrot', 'వాల్నట్'],
    featured: true,
    variants: [
      { variantName: '500gm', sku: 'DT-WAL-500', barcode: '8906102002001', netQuantity: 0.5, mrp: 449, sellingPrice: 429, stockQty: 40 },
      { variantName: '1kg', sku: 'DT-WAL-1KG', barcode: '8906102002002', netQuantity: 1, mrp: 879, sellingPrice: 849, stockQty: 25 },
    ],
  },
  {
    code: 'DT-RAISINS',
    name: 'Black Raisins',
    slug: 'black-raisins',
    categoryCode: 'DRY_FRUITS',
    storeCategorySlug: 'dry-fruits',
    hsnCode: '08134030',
    description: 'Sweet black raisins (kishmish).',
    searchAliases: ['raisins', 'kishmish', 'ఎండు ద్రాక్ష'],
    variants: [
      { variantName: '500gm', sku: 'DT-RAI-500', barcode: '8906102003001', netQuantity: 0.5, mrp: 199, sellingPrice: 189, stockQty: 70 },
      { variantName: '1kg', sku: 'DT-RAI-1KG', barcode: '8906102003002', netQuantity: 1, mrp: 379, sellingPrice: 359, stockQty: 45 },
    ],
  },
  {
    code: 'DT-MANGO-DRY',
    name: 'Dried Mango Slices',
    slug: 'dried-mango-slices',
    categoryCode: 'DRY_FRUITS',
    storeCategorySlug: 'dry-fruits',
    hsnCode: '08135020',
    description: 'Tangy Alphonso mango slices — no added sugar.',
    searchAliases: ['dry mango', 'mamidi torka', 'ఎండు మామిడి'],
    featured: true,
    variants: [
      { variantName: '500gm', sku: 'DT-MNG-500', barcode: '8906102004001', netQuantity: 0.5, mrp: 249, sellingPrice: 229, stockQty: 55 },
      { variantName: '1kg', sku: 'DT-MNG-1KG', barcode: '8906102004002', netQuantity: 1, mrp: 479, sellingPrice: 449, stockQty: 35 },
    ],
  },
  {
    code: 'DT-CASHEW',
    name: 'Cashew Nuts (Whole)',
    slug: 'cashew-nuts-whole',
    categoryCode: 'DRY_FRUITS',
    storeCategorySlug: 'dry-fruits',
    hsnCode: '08135010',
    description: 'W320 whole cashews — lightly roasted.',
    searchAliases: ['cashew', 'jeedipappu', 'జీడిపప్పు'],
    variants: [
      { variantName: '500gm', sku: 'DT-CAS-500', barcode: '8906102005001', netQuantity: 0.5, mrp: 399, sellingPrice: 379, stockQty: 60 },
      { variantName: '1kg', sku: 'DT-CAS-1KG', barcode: '8906102005002', netQuantity: 1, mrp: 779, sellingPrice: 749, stockQty: 40 },
    ],
  },
  // ── Dry Mutton ──
  {
    code: 'DT-MUTTON-VEP',
    name: 'Mutton Vepudu (Dry)',
    slug: 'mutton-vepudu-dry',
    categoryCode: 'DRY_MUTTON',
    storeCategorySlug: 'dry-meat',
    hsnCode: '02042200',
    description: 'Spicy dried mutton vepudu — heat and serve.',
    searchAliases: ['mutton vepudu', 'dry mutton', 'మటన్ వేపుడు'],
    featured: true,
    variants: [
      { variantName: '500gm', sku: 'DT-MVEP-500', barcode: '8906103001001', netQuantity: 0.5, mrp: 449, sellingPrice: 429, stockQty: 20 },
      { variantName: '1kg', sku: 'DT-MVEP-1KG', barcode: '8906103001002', netQuantity: 1, mrp: 879, sellingPrice: 849, stockQty: 12 },
    ],
  },
  {
    code: 'DT-MUTTON-SUKKA',
    name: 'Mutton Sukka (Dry)',
    slug: 'mutton-sukka-dry',
    categoryCode: 'DRY_MUTTON',
    storeCategorySlug: 'dry-meat',
    hsnCode: '02042200',
    description: 'Coastal style dried mutton sukka with spices.',
    searchAliases: ['mutton sukka', 'మటన్ సుక్కా'],
    variants: [
      { variantName: '500gm', sku: 'DT-MSUK-500', barcode: '8906103002001', netQuantity: 0.5, mrp: 469, sellingPrice: 449, stockQty: 18 },
      { variantName: '1kg', sku: 'DT-MSUK-1KG', barcode: '8906103002002', netQuantity: 1, mrp: 919, sellingPrice: 879, stockQty: 10 },
    ],
  },
  // ── Dry Chicken ──
  {
    code: 'DT-CHICKEN-SUKKA',
    name: 'Chicken Sukka (Dry)',
    slug: 'chicken-sukka-dry',
    categoryCode: 'DRY_CHICKEN',
    storeCategorySlug: 'dry-meat',
    hsnCode: '02071400',
    description: 'Traditional dried chicken sukka.',
    searchAliases: ['chicken sukka', 'dry chicken', 'చికెన్ సుక్కా'],
    featured: true,
    variants: [
      { variantName: '500gm', sku: 'DT-CSUK-500', barcode: '8906103003001', netQuantity: 0.5, mrp: 349, sellingPrice: 329, stockQty: 25 },
      { variantName: '1kg', sku: 'DT-CSUK-1KG', barcode: '8906103003002', netQuantity: 1, mrp: 679, sellingPrice: 649, stockQty: 15 },
    ],
  },
  {
    code: 'DT-CHICKEN-JERKY',
    name: 'Chicken Jerky',
    slug: 'chicken-jerky',
    categoryCode: 'DRY_CHICKEN',
    storeCategorySlug: 'dry-meat',
    hsnCode: '02071400',
    description: 'Smoked and dried chicken jerky strips.',
    searchAliases: ['chicken jerky', 'smoked chicken'],
    variants: [
      { variantName: '500gm', sku: 'DT-CJER-500', barcode: '8906103004001', netQuantity: 0.5, mrp: 329, sellingPrice: 309, stockQty: 30 },
      { variantName: '1kg', sku: 'DT-CJER-1KG', barcode: '8906103004002', netQuantity: 1, mrp: 639, sellingPrice: 609, stockQty: 18 },
    ],
  },
  // ── Dry Fish ──
  {
    code: 'DT-FISH-KORAMEENU',
    name: 'Dry Korameenu Fish',
    slug: 'dry-korameenu-fish',
    categoryCode: 'DRY_FISH',
    storeCategorySlug: 'dry-meat',
    hsnCode: '03055900',
    description: 'Traditionally dried korameenu (murrel) slices.',
    searchAliases: ['korameenu', 'dry fish', 'ఎండు చేప'],
    featured: true,
    variants: [
      { variantName: '500gm', sku: 'DT-FISH-500', barcode: '8906103005001', netQuantity: 0.5, mrp: 399, sellingPrice: 379, stockQty: 22 },
      { variantName: '1kg', sku: 'DT-FISH-1KG', barcode: '8906103005002', netQuantity: 1, mrp: 779, sellingPrice: 749, stockQty: 12 },
    ],
  },
  {
    code: 'DT-PRAWNS-DRY',
    name: 'Dry Prawns',
    slug: 'dry-prawns',
    categoryCode: 'DRY_FISH',
    storeCategorySlug: 'dry-meat',
    hsnCode: '03055900',
    description: 'Sun-dried prawns for curries and chutneys.',
    searchAliases: ['dry prawns', 'royyala', 'ఎండు రొయ్యలు'],
    variants: [
      { variantName: '500gm', sku: 'DT-PRAWN-500', barcode: '8906103006001', netQuantity: 0.5, mrp: 449, sellingPrice: 429, stockQty: 20 },
      { variantName: '1kg', sku: 'DT-PRAWN-1KG', barcode: '8906103006002', netQuantity: 1, mrp: 879, sellingPrice: 849, stockQty: 10 },
    ],
  },
  {
    code: 'DT-ANCHOVY-DRY',
    name: 'Dry Anchovy (Nethallu)',
    slug: 'dry-anchovy-nethallu',
    categoryCode: 'DRY_FISH',
    storeCategorySlug: 'dry-meat',
    hsnCode: '03055900',
    description: 'Small dried anchovy — nethallu for podi and fry.',
    searchAliases: ['nethallu', 'anchovy', 'నెత్తలు'],
    variants: [
      { variantName: '500gm', sku: 'DT-NETH-500', barcode: '8906103007001', netQuantity: 0.5, mrp: 299, sellingPrice: 279, stockQty: 35 },
      { variantName: '1kg', sku: 'DT-NETH-1KG', barcode: '8906103007002', netQuantity: 1, mrp: 579, sellingPrice: 549, stockQty: 20 },
    ],
  },
];

async function ensureHsn(code: string, gstId: string) {
  await prisma.hsnCode.upsert({
    where: { code },
    update: { gstRateId: gstId },
    create: { code, description: code, gstRateId: gstId, isActive: true },
  });
}

async function ensureEcommerceCategories(industryId: string) {
  const map: Record<string, string> = {};
  const roots = DRIED_CATEGORIES.filter((c) => !('parent' in c));
  const children = DRIED_CATEGORIES.filter((c): c is typeof c & { parent: string } => 'parent' in c);

  for (const cat of roots) {
    const row = await prisma.category.upsert({
      where: { industryId_code: { industryId, code: cat.code } },
      update: { name: cat.name, isActive: true, deletedAt: null },
      create: { industryId, code: cat.code, name: cat.name, isActive: true },
    });
    map[cat.code] = row.id;
  }
  for (const cat of children) {
    const parentId = map[cat.parent];
    const row = await prisma.category.upsert({
      where: { industryId_code: { industryId, code: cat.code } },
      update: { name: cat.name, parentId, isActive: true, deletedAt: null },
      create: { industryId, code: cat.code, name: cat.name, parentId, isActive: true },
    });
    map[cat.code] = row.id;
  }
  return map;
}

async function main() {
  const tenant = await prisma.tenant.findFirst({
    where: { mobile: TENANT_MOBILE, deletedAt: null },
  });
  if (!tenant) throw new Error(`Tenant ${TENANT_MOBILE} not found — run pnpm db:seed-drytuch`);

  const industry = await prisma.industry.findFirst({
    where: { code: 'ECOMMERCE', deletedAt: null },
  });
  if (!industry) throw new Error('ECOMMERCE industry missing — run pnpm db:seed');

  const gst5 = await prisma.gstRate.findFirst({ where: { code: 'GST5' } });
  if (!gst5) throw new Error('GST5 missing — run pnpm db:seed');

  const kgUom = await prisma.unitOfMeasure.findFirst({ where: { code: 'KG' } });
  if (!kgUom) throw new Error('KG UOM missing');

  const brand = await prisma.brand.upsert({
    where: { code: 'DRYTUCH' },
    update: { name: 'Drytuch', description: 'Drytuch — dried foods & preserves' },
    create: { code: 'DRYTUCH', name: 'Drytuch', description: 'Drytuch dried foods', isActive: true },
  });

  const hsnCodes = [...new Set(DRIED_PRODUCTS.map((p) => p.hsnCode))];
  for (const code of hsnCodes) await ensureHsn(code, gst5.id);

  const categoryMap = await ensureEcommerceCategories(industry.id);

  const warehouse = await prisma.warehouse.findFirst({
    where: { tenantId: tenant.id, deletedAt: null },
  });
  if (!warehouse) throw new Error('Warehouse missing');

  const storeCategoryIds: Record<string, string> = {};
  for (const sc of STORE_CATEGORIES) {
    const row = await prisma.storeCategory.upsert({
      where: { tenantId_slug: { tenantId: tenant.id, slug: sc.slug } },
      update: { name: sc.name, description: sc.description, sortOrder: sc.sortOrder, active: true },
      create: { tenantId: tenant.id, ...sc },
    });
    storeCategoryIds[sc.slug] = row.id;
  }

  let globalCount = 0;
  let tenantCount = 0;
  let storeCount = 0;

  for (const seed of DRIED_PRODUCTS) {
    const categoryId = categoryMap[seed.categoryCode];
    const hsn = await prisma.hsnCode.findFirst({ where: { code: seed.hsnCode } });
    if (!categoryId) continue;

    const globalProduct = await prisma.globalProduct.upsert({
      where: { code: seed.code },
      update: {
        name: seed.name,
        industryId: industry.id,
        brandId: brand.id,
        categoryId,
        hsnId: hsn?.id,
        gstRateId: gst5.id,
        description: seed.description,
        isApproved: true,
        approvalStatus: 'APPROVED',
        isActive: true,
        searchKeywords: seed.searchAliases,
      },
      create: {
        code: seed.code,
        name: seed.name,
        slug: seed.slug,
        industryId: industry.id,
        brandId: brand.id,
        categoryId,
        hsnId: hsn?.id,
        gstRateId: gst5.id,
        description: seed.description,
        isApproved: true,
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        isActive: true,
        searchKeywords: seed.searchAliases,
      },
    });
    globalCount++;

    for (const alias of seed.searchAliases) {
      await prisma.globalProductAlias.upsert({
        where: { globalProductId_alias: { globalProductId: globalProduct.id, alias } },
        update: { normalizedAlias: alias.toLowerCase() },
        create: {
          globalProductId: globalProduct.id,
          alias,
          normalizedAlias: alias.toLowerCase(),
        },
      });
    }

    const globalVariants: Array<{ id: string; variantName: string; sku: string | null }> = [];

    for (const v of seed.variants) {
      const existingGv = await prisma.globalProductVariant.findFirst({
        where: { globalProductId: globalProduct.id, sku: v.sku },
      });
      const gv = existingGv
        ? await prisma.globalProductVariant.update({
            where: { id: existingGv.id },
            data: {
              variantName: v.variantName,
              barcode: v.barcode,
              baseUomId: kgUom.id,
              netQuantity: v.netQuantity,
              isActive: true,
            },
          })
        : await prisma.globalProductVariant.create({
            data: {
              globalProductId: globalProduct.id,
              variantName: v.variantName,
              sku: v.sku,
              barcode: v.barcode,
              baseUomId: kgUom.id,
              netQuantity: v.netQuantity,
              isActive: true,
            },
          });
      globalVariants.push({ id: gv.id, variantName: gv.variantName, sku: gv.sku });
    }

    const tenantProduct = await prisma.tenantProduct.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: seed.code } },
      update: {
        name: seed.name,
        globalProductId: globalProduct.id,
        brandId: brand.id,
        categoryId,
        gstRateId: gst5.id,
        hsnId: hsn?.id,
        searchAliases: seed.searchAliases,
        isActive: true,
        deletedAt: null,
      },
      create: {
        tenantId: tenant.id,
        code: seed.code,
        name: seed.name,
        globalProductId: globalProduct.id,
        brandId: brand.id,
        categoryId,
        gstRateId: gst5.id,
        hsnId: hsn?.id,
        searchAliases: seed.searchAliases,
        isActive: true,
      },
    });
    tenantCount++;

    for (const v of seed.variants) {
      const gv = globalVariants.find((g) => g.sku === v.sku);
      const existingTv = await prisma.tenantProductVariant.findFirst({
        where: { tenantId: tenant.id, sku: v.sku, deletedAt: null },
      });

      const variant = existingTv
        ? await prisma.tenantProductVariant.update({
            where: { id: existingTv.id },
            data: {
              variantName: v.variantName,
              globalVariantId: gv?.id,
              mrp: v.mrp,
              sellingPrice: v.sellingPrice,
              isActive: true,
            },
          })
        : await prisma.tenantProductVariant.create({
            data: {
              tenantId: tenant.id,
              tenantProductId: tenantProduct.id,
              globalVariantId: gv?.id,
              variantName: v.variantName,
              sku: v.sku,
              barcode: v.barcode,
              baseUomId: kgUom.id,
              netQuantity: v.netQuantity,
              mrp: v.mrp,
              sellingPrice: v.sellingPrice,
              isActive: true,
            },
          });

      if (v.stockQty && v.stockQty > 0) {
        await prisma.stockBalance.upsert({
          where: {
            tenantId_warehouseId_tenantProductVariantId: {
              tenantId: tenant.id,
              warehouseId: warehouse.id,
              tenantProductVariantId: variant.id,
            },
          },
          create: {
            tenantId: tenant.id,
            warehouseId: warehouse.id,
            tenantProductVariantId: variant.id,
            quantityOnHand: v.stockQty,
          },
          update: { quantityOnHand: v.stockQty },
        });
      }

      const storeCatId = storeCategoryIds[seed.storeCategorySlug];
      if (storeCatId) {
        const storeSlug = `${seed.slug}-${v.variantName.replace(/\s/g, '')}`;
        const weightGrams = v.netQuantity >= 1 ? 1000 : 500;
        await prisma.storeProduct.upsert({
          where: { tenantId_slug: { tenantId: tenant.id, slug: storeSlug } },
          update: {
            name: `${seed.name} (${v.variantName})`,
            description: seed.description,
            price: v.sellingPrice,
            compareAt: v.mrp > v.sellingPrice ? v.mrp : null,
            weight: weightGrams,
            unit: 'g',
            stock: v.stockQty ?? 0,
            featured: seed.featured ?? false,
            active: true,
            categoryId: storeCatId,
          },
          create: {
            tenantId: tenant.id,
            categoryId: storeCatId,
            name: `${seed.name} (${v.variantName})`,
            slug: storeSlug,
            description: seed.description,
            price: v.sellingPrice,
            compareAt: v.mrp > v.sellingPrice ? v.mrp : null,
            weight: weightGrams,
            unit: 'g',
            stock: v.stockQty ?? 0,
            featured: seed.featured ?? false,
          },
        });
        storeCount++;
      }
    }
  }

  console.log(`✅ DryTuch dried foods seeded for ${TENANT_MOBILE}`);
  console.log(`   Global products: ${globalCount} (GST 5%)`);
  console.log(`   Tenant products imported: ${tenantCount}`);
  console.log(`   Storefront SKUs (500gm + 1kg): ${storeCount}`);
  console.log(`   Categories: Dry Vegetables, Dry Fruits, Dry Mutton/Chicken/Fish`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
