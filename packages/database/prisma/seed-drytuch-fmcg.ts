/**
 * FMCG kirana catalog + stock for Drytuch demo (9100100005).
 * Run: pnpm db:seed-drytuch-fmcg
 */
import { PrismaClient, StockEntryType } from '@prisma/client';

const prisma = new PrismaClient();

const TENANT_MOBILE = '9100100005';

type VariantSeed = {
  variantName: string;
  sku: string;
  barcode: string;
  baseUom: string;
  netQuantity: number;
  mrp: number;
  sellingPrice: number;
  stockQty?: number;
};

type ProductSeed = {
  code: string;
  name: string;
  brandCode: string;
  categoryCode: string;
  gstCode: string;
  hsnCode: string;
  searchAliases: string[];
  variants: VariantSeed[];
};

const EXTRA_BRANDS = [
  { code: 'GEMINI', name: 'Gemini', description: 'Gemini Food & Beverages' },
  { code: 'TARA', name: 'Tara', description: 'Tara Tea' },
  { code: 'AASHIRVAAD', name: 'Aashirvaad', description: 'ITC Aashirvaad staples' },
  { code: 'MTR', name: 'MTR', description: 'MTR Foods' },
  { code: 'MDH', name: 'MDH', description: 'MDH Spices' },
  { code: 'BRU', name: 'Brooke Bond Bru', description: 'Hindustan Unilever tea/coffee' },
  { code: 'RED_LABEL', name: 'Brooke Bond Red Label', description: 'Red Label tea' },
  { code: 'MADHUR', name: 'Madhur', description: 'Madhur sugar' },
];

const GROCERY_CATEGORIES: Array<{ code: string; name: string; parent?: string }> = [
  { code: 'GROCERY', name: 'Grocery & Staples' },
  { code: 'SALT', name: 'Salt', parent: 'GROCERY' },
  { code: 'SUGAR', name: 'Sugar', parent: 'GROCERY' },
  { code: 'TEA_COFFEE', name: 'Tea & Coffee', parent: 'GROCERY' },
  { code: 'ATTA_FLOUR', name: 'Atta & Flour', parent: 'GROCERY' },
  { code: 'RICE', name: 'Rice', parent: 'GROCERY' },
  { code: 'PULSES', name: 'Pulses & Dal', parent: 'GROCERY' },
  { code: 'SPICES', name: 'Spices & Masala', parent: 'GROCERY' },
  { code: 'EDIBLE_OIL', name: 'Edible Oil', parent: 'GROCERY' },
  { code: 'BISCUITS', name: 'Biscuits & Snacks', parent: 'GROCERY' },
  { code: 'BREAKFAST', name: 'Breakfast & South Indian', parent: 'GROCERY' },
];

const FMCG_PRODUCTS: ProductSeed[] = [
  {
    code: 'DT-TATA-SALT',
    name: 'Tata Salt',
    brandCode: 'TATA',
    categoryCode: 'SALT',
    gstCode: 'GST5',
    hsnCode: '25010010',
    searchAliases: [
      'salt',
      'uppu',
      'ఉప్పు',
      'namak',
      'नमक',
      'tata salt',
      'tata uppu',
      'టాటా ఉప్పు',
      'iodised salt',
    ],
    variants: [
      {
        variantName: '1kg',
        sku: 'DT-SALT-1KG',
        barcode: '8901030865018',
        baseUom: 'KG',
        netQuantity: 1,
        mrp: 30,
        sellingPrice: 28,
        stockQty: 120,
      },
      {
        variantName: '500gm',
        sku: 'DT-SALT-500G',
        barcode: '8901030865001',
        baseUom: 'KG',
        netQuantity: 0.5,
        mrp: 18,
        sellingPrice: 16,
        stockQty: 80,
      },
    ],
  },
  {
    code: 'DT-MADHUR-SUGAR',
    name: 'Madhur Sugar',
    brandCode: 'MADHUR',
    categoryCode: 'SUGAR',
    gstCode: 'GST5',
    hsnCode: '17011490',
    searchAliases: [
      'sugar',
      'chekkara',
      'చక్కర',
      'chini',
      'चीनी',
      'shakkar',
      'sakkare',
      'panchadara',
      'పంచదార',
    ],
    variants: [
      {
        variantName: '1kg',
        sku: 'DT-SUGAR-1KG',
        barcode: '8906000010001',
        baseUom: 'KG',
        netQuantity: 1,
        mrp: 55,
        sellingPrice: 52,
        stockQty: 200,
      },
      {
        variantName: '5kg',
        sku: 'DT-SUGAR-5KG',
        barcode: '8906000010005',
        baseUom: 'KG',
        netQuantity: 5,
        mrp: 260,
        sellingPrice: 245,
        stockQty: 40,
      },
    ],
  },
  {
    code: 'DT-GEMINI-TEA',
    name: 'Gemini Tea Powder',
    brandCode: 'GEMINI',
    categoryCode: 'TEA_COFFEE',
    gstCode: 'GST5',
    hsnCode: '09023020',
    searchAliases: [
      'gemini tea',
      'gemini tea powder',
      'tea powder',
      'tea pdr',
      'tep powder',
      'టీ పౌడర్',
      'chai powder',
      'चाय पाउडर',
    ],
    variants: [
      {
        variantName: '500gm',
        sku: 'DT-GEMINI-TEA-500',
        barcode: '8906010010500',
        baseUom: 'GM',
        netQuantity: 500,
        mrp: 280,
        sellingPrice: 265,
        stockQty: 45,
      },
      {
        variantName: '250gm',
        sku: 'DT-GEMINI-TEA-250',
        barcode: '8906010010250',
        baseUom: 'GM',
        netQuantity: 250,
        mrp: 145,
        sellingPrice: 138,
        stockQty: 30,
      },
    ],
  },
  {
    code: 'DT-TARA-TEA',
    name: 'Tara Tea Powder',
    brandCode: 'TARA',
    categoryCode: 'TEA_COFFEE',
    gstCode: 'GST5',
    hsnCode: '09023020',
    searchAliases: [
      'tara tea',
      'tara tea powder',
      'tea powder',
      'tea pdr',
      'tep powder',
      'టara tea',
      'tara chai',
    ],
    variants: [
      {
        variantName: '500gm',
        sku: 'DT-TARA-TEA-500',
        barcode: '8906020010500',
        baseUom: 'GM',
        netQuantity: 500,
        mrp: 260,
        sellingPrice: 248,
        stockQty: 0,
      },
    ],
  },
  {
    code: 'DT-REDLABEL-TEA',
    name: 'Red Label Tea Powder',
    brandCode: 'RED_LABEL',
    categoryCode: 'TEA_COFFEE',
    gstCode: 'GST5',
    hsnCode: '09023020',
    searchAliases: [
      'red label tea',
      'red label',
      'brooke bond tea',
      'tea powder',
      'tea pdr',
      'tep powder',
      'lal label',
      'रेड लेबल',
    ],
    variants: [
      {
        variantName: '500gm',
        sku: 'DT-RED-TEA-500',
        barcode: '8906030010500',
        baseUom: 'GM',
        netQuantity: 500,
        mrp: 320,
        sellingPrice: 305,
        stockQty: 0,
      },
    ],
  },
  {
    code: 'DT-AASHIRVAAD-ATTA',
    name: 'Aashirvaad Wheat Atta',
    brandCode: 'AASHIRVAAD',
    categoryCode: 'ATTA_FLOUR',
    gstCode: 'GST5',
    hsnCode: '11010000',
    searchAliases: [
      'atta',
      'wheat atta',
      'godhuma pindi',
      'గోధుమ పిండి',
      'aata',
      'आटा',
      'aashirvaad atta',
      'whole wheat flour',
      'gothambu maavu',
      'கோதுமை மாவு',
    ],
    variants: [
      {
        variantName: '5kg',
        sku: 'DT-ATTA-5KG',
        barcode: '8906040050001',
        baseUom: 'KG',
        netQuantity: 5,
        mrp: 280,
        sellingPrice: 265,
        stockQty: 60,
      },
      {
        variantName: '10kg',
        sku: 'DT-ATTA-10KG',
        barcode: '8906040100001',
        baseUom: 'KG',
        netQuantity: 10,
        mrp: 520,
        sellingPrice: 495,
        stockQty: 25,
      },
    ],
  },
  {
    code: 'DT-CORN-FLOUR',
    name: 'Corn Flour',
    brandCode: 'MTR',
    categoryCode: 'ATTA_FLOUR',
    gstCode: 'GST5',
    hsnCode: '11022000',
    searchAliases: [
      'corn flour',
      'cornflour',
      'makka atta',
      'makai ka atta',
      'मक्का का आटा',
      'corn starch',
      'chola maavu',
    ],
    variants: [
      {
        variantName: '500gm',
        sku: 'DT-CORN-500',
        barcode: '8906050000500',
        baseUom: 'GM',
        netQuantity: 500,
        mrp: 45,
        sellingPrice: 42,
        stockQty: 0,
      },
    ],
  },
  {
    code: 'DT-FORTUNE-OIL',
    name: 'Fortune Sunlite Oil',
    brandCode: 'FORTUNE',
    categoryCode: 'EDIBLE_OIL',
    gstCode: 'GST5',
    hsnCode: '15121110',
    searchAliases: [
      'oil',
      'sunflower oil',
      'nune',
      'నూనె',
      'tel',
      'तेल',
      'cooking oil',
      'fortune oil',
    ],
    variants: [
      {
        variantName: '1 Litre',
        sku: 'DT-OIL-1L',
        barcode: '8901066221001',
        baseUom: 'LTR',
        netQuantity: 1,
        mrp: 165,
        sellingPrice: 158,
        stockQty: 48,
      },
    ],
  },
  {
    code: 'DT-SONA-RICE',
    name: 'Sona Masoori Rice',
    brandCode: 'TATA',
    categoryCode: 'RICE',
    gstCode: 'GST5',
    hsnCode: '10063020',
    searchAliases: [
      'rice',
      'biyyam',
      'బియ్యం',
      'chawal',
      'चावल',
      'sona masoori',
      'sona rice',
      'masoori biyyam',
    ],
    variants: [
      {
        variantName: '25kg',
        sku: 'DT-RICE-25KG',
        barcode: '8902001025001',
        baseUom: 'KG',
        netQuantity: 25,
        mrp: 1450,
        sellingPrice: 1380,
        stockQty: 15,
      },
      {
        variantName: '5kg',
        sku: 'DT-RICE-5KG',
        barcode: '8902001005001',
        baseUom: 'KG',
        netQuantity: 5,
        mrp: 320,
        sellingPrice: 305,
        stockQty: 35,
      },
    ],
  },
  {
    code: 'DT-TOOR-DAL',
    name: 'Toor Dal (Kandi Pappu)',
    brandCode: 'TATA',
    categoryCode: 'PULSES',
    gstCode: 'GST5',
    hsnCode: '07132010',
    searchAliases: [
      'toor dal',
      'kandi pappu',
      'kandipappu',
      'arhar dal',
      'तूर दाल',
      'thuvaram paruppu',
      'red gram',
    ],
    variants: [
      {
        variantName: '1kg',
        sku: 'DT-TOOR-1KG',
        barcode: '8906060010001',
        baseUom: 'KG',
        netQuantity: 1,
        mrp: 145,
        sellingPrice: 138,
        stockQty: 50,
      },
    ],
  },
  {
    code: 'DT-TURMERIC',
    name: 'Turmeric Powder',
    brandCode: 'MDH',
    categoryCode: 'SPICES',
    gstCode: 'GST5',
    hsnCode: '09103030',
    searchAliases: [
      'turmeric',
      'pasupu',
      'పసుపు',
      'haldi',
      'हल्दी',
      'manjal podi',
      'masala',
    ],
    variants: [
      {
        variantName: '100gm',
        sku: 'DT-HALDI-100',
        barcode: '8906070000100',
        baseUom: 'GM',
        netQuantity: 100,
        mrp: 35,
        sellingPrice: 32,
        stockQty: 100,
      },
    ],
  },
  {
    code: 'DT-MDH-GARAM',
    name: 'MDH Garam Masala',
    brandCode: 'MDH',
    categoryCode: 'SPICES',
    gstCode: 'GST5',
    hsnCode: '09109100',
    searchAliases: [
      'garam masala',
      'mdh garam masala',
      'masala powder',
      'garam masala powder',
      'north masala',
    ],
    variants: [
      {
        variantName: '100gm',
        sku: 'DT-GARAM-100',
        barcode: '8906080000100',
        baseUom: 'GM',
        netQuantity: 100,
        mrp: 85,
        sellingPrice: 78,
        stockQty: 40,
      },
    ],
  },
  {
    code: 'DT-IDLI-RAVA',
    name: 'Idli Rava',
    brandCode: 'MTR',
    categoryCode: 'BREAKFAST',
    gstCode: 'GST5',
    hsnCode: '11031900',
    searchAliases: [
      'idli rava',
      'idli ravva',
      'ఇడ్లి రవ్వ',
      'south rava',
      'rava idli',
      'sooji idli',
    ],
    variants: [
      {
        variantName: '1kg',
        sku: 'DT-IDLI-1KG',
        barcode: '8906090010001',
        baseUom: 'KG',
        netQuantity: 1,
        mrp: 55,
        sellingPrice: 50,
        stockQty: 20,
      },
    ],
  },
  {
    code: 'DT-POHA',
    name: 'Thick Poha (Avalakki)',
    brandCode: 'MTR',
    categoryCode: 'BREAKFAST',
    gstCode: 'GST5',
    hsnCode: '19041020',
    searchAliases: [
      'poha',
      'avalakki',
      'atukulu',
      'అటుకulu',
      'chivda raw',
      'flattened rice',
      'north poha',
    ],
    variants: [
      {
        variantName: '500gm',
        sku: 'DT-POHA-500',
        barcode: '8906100000500',
        baseUom: 'GM',
        netQuantity: 500,
        mrp: 45,
        sellingPrice: 42,
        stockQty: 0,
      },
    ],
  },
  {
    code: 'DT-PARLE-G',
    name: 'Parle-G Biscuits',
    brandCode: 'PARLE',
    categoryCode: 'BISCUITS',
    gstCode: 'GST18',
    hsnCode: '19053100',
    searchAliases: ['parle g', 'parle-g', 'biscuit', 'glucose biscuit', 'parle biscuit'],
    variants: [
      {
        variantName: '250g',
        sku: 'DT-PARLE-250',
        barcode: '8901719125001',
        baseUom: 'GM',
        netQuantity: 250,
        mrp: 30,
        sellingPrice: 28,
        stockQty: 90,
      },
    ],
  },
];

async function ensureHsn(code: string, gstId: string) {
  return prisma.hsnCode.upsert({
    where: { code },
    update: { gstRateId: gstId },
    create: {
      code,
      description: code,
      gstRateId: gstId,
      isActive: true,
    },
  });
}

async function ensureCategories(industryId: string) {
  const map: Record<string, string> = {};
  for (const cat of GROCERY_CATEGORIES.filter((c) => !c.parent)) {
    const row = await prisma.category.upsert({
      where: { industryId_code: { industryId, code: cat.code } },
      update: { name: cat.name },
      create: { industryId, code: cat.code, name: cat.name, isActive: true },
    });
    map[cat.code] = row.id;
  }
  for (const cat of GROCERY_CATEGORIES.filter((c) => c.parent)) {
    const parentId = map[cat.parent!];
    const row = await prisma.category.upsert({
      where: { industryId_code: { industryId, code: cat.code } },
      update: { name: cat.name, parentId },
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
  if (!tenant) {
    throw new Error(`Tenant ${TENANT_MOBILE} not found — run pnpm db:seed-drytuch first`);
  }

  const industry = await prisma.industry.findFirst({
    where: { id: tenant.industryId ?? undefined, deletedAt: null },
  });
  if (!industry) throw new Error('Tenant industry missing');

  const gst5 = await prisma.gstRate.findFirst({ where: { code: 'GST5' } });
  const gst18 = await prisma.gstRate.findFirst({ where: { code: 'GST18' } });
  if (!gst5 || !gst18) throw new Error('Run pnpm db:seed for GST rates');

  const uomMap: Record<string, string> = {};
  for (const code of ['KG', 'GM', 'LTR', 'PCS']) {
    const u = await prisma.unitOfMeasure.findFirst({ where: { code } });
    if (u) uomMap[code] = u.id;
  }

  for (const b of EXTRA_BRANDS) {
    await prisma.brand.upsert({
      where: { code: b.code },
      update: { name: b.name, description: b.description },
      create: { ...b, isActive: true },
    });
  }
  const brands = await prisma.brand.findMany();
  const brandMap = Object.fromEntries(brands.map((b) => [b.code, b.id]));

  const categoryMap = await ensureCategories(industry.id);

  const warehouse = await prisma.warehouse.findFirst({
    where: { tenantId: tenant.id, deletedAt: null },
  });
  if (!warehouse) throw new Error('Warehouse missing — run db:seed-drytuch');

  for (const hsn of ['17011490', '09023020', '11010000', '11022000', '09109100', '11031900', '19041020']) {
    await ensureHsn(hsn, gst5.id);
  }

  let productCount = 0;
  let variantCount = 0;
  let stockCount = 0;

  for (const seed of FMCG_PRODUCTS) {
    const brandId = brandMap[seed.brandCode];
    const categoryId = categoryMap[seed.categoryCode];
    const gstRateId = seed.gstCode === 'GST18' ? gst18.id : gst5.id;
    const hsn = await prisma.hsnCode.findFirst({ where: { code: seed.hsnCode } });

    const product = await prisma.tenantProduct.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: seed.code } },
      update: {
        name: seed.name,
        searchAliases: seed.searchAliases,
        brandId,
        categoryId,
        gstRateId,
        hsnId: hsn?.id,
        isActive: true,
        deletedAt: null,
      },
      create: {
        tenantId: tenant.id,
        code: seed.code,
        name: seed.name,
        searchAliases: seed.searchAliases,
        brandId,
        categoryId,
        gstRateId,
        hsnId: hsn?.id,
        isActive: true,
      },
    });
    productCount++;

    for (const v of seed.variants) {
      const baseUomId = uomMap[v.baseUom];
      if (!baseUomId) continue;

      const existing = await prisma.tenantProductVariant.findFirst({
        where: { tenantId: tenant.id, sku: v.sku, deletedAt: null },
      });

      const variant = existing
        ? await prisma.tenantProductVariant.update({
            where: { id: existing.id },
            data: {
              variantName: v.variantName,
              barcode: v.barcode,
              mrp: v.mrp,
              sellingPrice: v.sellingPrice,
              isActive: true,
            },
          })
        : await prisma.tenantProductVariant.create({
            data: {
              tenantId: tenant.id,
              tenantProductId: product.id,
              variantName: v.variantName,
              sku: v.sku,
              barcode: v.barcode,
              baseUomId,
              netQuantity: v.netQuantity,
              mrp: v.mrp,
              sellingPrice: v.sellingPrice,
              isActive: true,
            },
          });
      variantCount++;

      if (v.stockQty && v.stockQty > 0) {
        const balance = await prisma.stockBalance.upsert({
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

        await prisma.stockLedgerEntry.create({
          data: {
            tenantId: tenant.id,
            warehouseId: warehouse.id,
            tenantProductVariantId: variant.id,
            entryType: StockEntryType.OPENING,
            entryDate: new Date(),
            quantityIn: v.stockQty,
            quantityOut: 0,
            balanceAfter: Number(balance.quantityOnHand),
            unitCost: v.sellingPrice,
            notes: 'FMCG demo seed',
          },
        });
        stockCount++;
      } else {
        await prisma.stockBalance.deleteMany({
          where: {
            tenantId: tenant.id,
            warehouseId: warehouse.id,
            tenantProductVariantId: variant.id,
          },
        });
      }
    }
  }

  const sampleCustomer = await prisma.businessPartner.findFirst({
    where: {
      tenantId: tenant.id,
      mobile: '9876500005',
      deletedAt: null,
    },
  });
  if (!sampleCustomer) {
    await prisma.businessPartner.create({
      data: {
        tenantId: tenant.id,
        code: 'RAMU-KIRANA',
        legalName: 'Ramu Kirana Store',
        displayName: 'రాము కిరాణా',
        mobile: '9876500005',
        creditLimit: 50000,
        roles: { create: { role: 'CUSTOMER' } },
      },
    });
  }

  console.log(`✅ Drytuch FMCG catalog seeded for ${TENANT_MOBILE}`);
  console.log(`   Products: ${productCount} | Variants: ${variantCount} | Stock lines: ${stockCount}`);
  console.log(`   Tea powder brands (ambiguous demo): Gemini, Tara, Red Label`);
  console.log(`   No stock: Tara Tea, Red Label Tea, Corn Flour, Poha`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
