/**
 * HexBee — honey, ghee & cold-pressed oils ecommerce bootstrap.
 *
 * Run: pnpm db:seed && pnpm --filter @gumasta/database db:seed-hexbee
 * Local shop: set host / ?store=hexbee per tenant resolver · slug `hexbee`
 * Production domain: hexbeefarms.com (DNS A → Coolify VPS; optional hexbee.gumasta.amoghnya.in demo)
 */
import { PrismaClient, EntityStatus, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const HEX = {
  industryCode: 'ECOMMERCE',
  businessName: 'HexBee',
  email: 'admin@hexbeefarms.com',
  tenantMobile: '6305919042',
  adminMobile: '6305919042',
  mpin: '9042',
  password: 'HexBee@2026',
  storeSlug: 'hexbee',
  customDomain: 'hexbeefarms.com',
};

const INDUSTRY_MODULES = [
  'storefront',
  'inventory',
  'catalog',
  'sales',
  'purchase',
  'partner',
  'digital_marketing',
  'accounting',
];

const GOOGLE_GROCERY = 'Food, Beverages & Tobacco > Food Items';

const CATEGORIES = [
  {
    slug: 'honey',
    name: 'Honey',
    description: 'Raw & forest honey — unadulterated, lab-checked',
    sortOrder: 1,
    image: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800&q=80',
  },
  {
    slug: 'ghee',
    name: 'Ghee',
    description: 'Slow-churned bilona & A2 cow ghee',
    sortOrder: 2,
    image: 'https://images.unsplash.com/photo-1628088062854-d1870b4553da?w=800&q=80',
  },
  {
    slug: 'cold-pressed-oils',
    name: 'Cold-Pressed Oils',
    description: 'Wooden-ghani oils — groundnut, coconut, sesame',
    sortOrder: 3,
    image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800&q=80',
  },
];

const PRODUCTS = [
  {
    slug: 'wild-forest-honey-500g',
    name: 'Wild Forest Honey',
    categorySlug: 'honey',
    description:
      'Multi-floral forest honey — lightly filtered, no sugar syrup. Rich aroma, natural crystallisation.',
    price: 549,
    compareAt: 649,
    stock: 200,
    featured: true,
    weight: 500,
    unit: 'g',
    image: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800&q=80',
  },
  {
    slug: 'raw-honey-250g',
    name: 'Raw Honey',
    categorySlug: 'honey',
    description: 'Single-origin raw honey in a glass jar — traceable batches, FSSAI packed.',
    price: 299,
    compareAt: null as number | null,
    stock: 240,
    featured: true,
    weight: 250,
    unit: 'g',
    image: 'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=800&q=80',
  },
  {
    slug: 'bilona-cow-ghee-500ml',
    name: 'Bilona Cow Ghee',
    categorySlug: 'ghee',
    description:
      'Traditional bilona-churned ghee from A2 milk — nutty aroma, golden clarity.',
    price: 899,
    compareAt: 999,
    stock: 120,
    featured: true,
    weight: 500,
    unit: 'ml',
    image: 'https://images.unsplash.com/photo-1628088062854-d1870b4553da?w=800&q=80',
  },
  {
    slug: 'a2-cow-ghee-1l',
    name: 'A2 Cow Ghee (1 L)',
    categorySlug: 'ghee',
    description: 'Everyday A2 ghee for cooking — slow clarified, no preservatives.',
    price: 1599,
    compareAt: null as number | null,
    stock: 80,
    featured: true,
    weight: 1000,
    unit: 'ml',
    image: 'https://images.unsplash.com/photo-1589985270826-4b895291af77?w=800&q=80',
  },
  {
    slug: 'groundnut-cold-pressed-oil-1l',
    name: 'Groundnut Cold-Pressed Oil',
    categorySlug: 'cold-pressed-oils',
    description: 'Wood-pressed groundnut oil — high smoke point, nutty finish for everyday cooking.',
    price: 449,
    compareAt: null as number | null,
    stock: 150,
    featured: true,
    weight: 1000,
    unit: 'ml',
    image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800&q=80',
  },
  {
    slug: 'coconut-cold-pressed-oil-500ml',
    name: 'Coconut Cold-Pressed Oil',
    categorySlug: 'cold-pressed-oils',
    description: 'Fresh copra, low-heat extraction — light coconut notes for south Indian cooking.',
    price: 349,
    compareAt: 399,
    stock: 160,
    featured: true,
    weight: 500,
    unit: 'ml',
    image: 'https://images.unsplash.com/photo-1609501676725-7186f017a9b8?w=800&q=80',
  },
  {
    slug: 'sesame-cold-pressed-oil-500ml',
    name: 'Sesame Cold-Pressed Oil',
    categorySlug: 'cold-pressed-oils',
    description: 'Gingelly oil from premium sesame — cold pressed for salads and tempering.',
    price: 379,
    compareAt: null as number | null,
    stock: 140,
    featured: false,
    weight: 500,
    unit: 'ml',
    image: 'https://images.unsplash.com/photo-1606914509764-f011062eec63?w=800&q=80',
  },
];

const ADMIN_PERMS = [
  'tenant.read',
  'tenant.update',
  'product.read',
  'product.create',
  'product.update',
  'product.delete',
  'order.read',
  'order.update',
  'partner.create',
  'partner.read',
  'partner.update',
  'inventory.stock.read',
  'inventory.stock.adjust',
  'catalog.tenant-product.create',
  'catalog.tenant-product.read',
  'catalog.tenant-product.update',
  'sales.invoice.create',
  'sales.invoice.read',
];

async function ensureIndustryModules(industryId: string) {
  for (const moduleCode of INDUSTRY_MODULES) {
    await prisma.industryModule.upsert({
      where: { industryId_moduleCode: { industryId, moduleCode } },
      update: { isEnabled: true, deletedAt: null },
      create: { industryId, moduleCode, isEnabled: true },
    });
  }
}

async function ensureOrg(tenantId: string) {
  let bu = await prisma.businessUnit.findFirst({
    where: { tenantId, code: 'MAIN', deletedAt: null },
  });
  if (!bu) {
    bu = await prisma.businessUnit.create({
      data: {
        tenantId,
        name: 'HexBee',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  let branch = await prisma.branch.findFirst({
    where: { tenantId, code: 'MAIN', deletedAt: null },
  });
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        tenantId,
        businessUnitId: bu.id,
        name: 'Main Fulfilment',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  let warehouse = await prisma.warehouse.findFirst({
    where: { tenantId, code: 'MAIN', deletedAt: null },
  });
  if (!warehouse) {
    warehouse = await prisma.warehouse.create({
      data: {
        tenantId,
        businessUnitId: bu.id,
        branchId: branch.id,
        name: 'HexBee Warehouse',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  return { bu, branch, warehouse };
}

async function ensureAdmin(tenantId: string) {
  const mpinHash = await bcrypt.hash(HEX.mpin, 12);
  const passwordHash = await bcrypt.hash(HEX.password, 12);

  let role = await prisma.role.findFirst({
    where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        tenantId,
        name: 'Tenant Admin',
        code: 'TENANT_ADMIN',
        description: `Administrator for ${HEX.businessName}`,
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const permissions = await prisma.permission.findMany({
    where: { code: { in: ADMIN_PERMS } },
  });
  for (const perm of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
      update: {},
      create: { roleId: role.id, permissionId: perm.id },
    });
  }

  await prisma.user.updateMany({
    where: {
      mobile: HEX.adminMobile,
      email: { not: HEX.email },
      deletedAt: null,
    },
    data: { mobile: null },
  });

  const user = await prisma.user.upsert({
    where: { email: HEX.email },
    update: {
      tenantId,
      mobile: HEX.adminMobile,
      mpinHash,
      passwordHash,
      firstName: 'HexBee',
      lastName: 'Admin',
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: HEX.email,
      mobile: HEX.adminMobile,
      mpinHash,
      passwordHash,
      firstName: 'HexBee',
      lastName: 'Admin',
      tenantId,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  return user;
}

async function main() {
  const industry = await prisma.industry.findFirst({
    where: { code: HEX.industryCode, deletedAt: null },
  });
  if (!industry) {
    throw new Error(`Industry ${HEX.industryCode} not found — run pnpm db:seed first`);
  }

  await ensureIndustryModules(industry.id);

  const existing = await prisma.tenant.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { email: HEX.email },
        { mobile: HEX.tenantMobile },
        { businessName: { equals: HEX.businessName, mode: 'insensitive' } },
      ],
    },
  });

  const tenant = existing
    ? await prisma.tenant.update({
        where: { id: existing.id },
        data: {
          businessName: HEX.businessName,
          mobile: HEX.tenantMobile,
          email: HEX.email,
          industryId: industry.id,
          status: EntityStatus.ACTIVE,
        },
      })
    : await prisma.tenant.create({
        data: {
          industryId: industry.id,
          businessName: HEX.businessName,
          mobile: HEX.tenantMobile,
          email: HEX.email,
          status: EntityStatus.ACTIVE,
        },
      });

  const { warehouse } = await ensureOrg(tenant.id);
  await ensureAdmin(tenant.id);

  const clash = await prisma.storeSettings.findFirst({
    where: {
      OR: [
        { storeSlug: HEX.storeSlug, tenantId: { not: tenant.id } },
        { customDomain: HEX.customDomain, tenantId: { not: tenant.id } },
      ],
    },
  });
  if (clash) {
    await prisma.storeSettings.update({
      where: { id: clash.id },
      data: {
        storeSlug:
          clash.storeSlug === HEX.storeSlug ? `${HEX.storeSlug}-old` : clash.storeSlug,
        customDomain:
          clash.customDomain === HEX.customDomain ? null : clash.customDomain,
      },
    });
  }

  const brandCopy = {
    storeName: 'HexBee',
    storeSlug: HEX.storeSlug,
    customDomain: HEX.customDomain,
    brandName: 'HexBee',
    supportEmail: HEX.email,
    supportPhone: HEX.adminMobile,
    primaryColor: '#3D2914',
    secondaryColor: '#E8A317',
    metaTitle: 'HexBee — Pure Honey, Ghee & Cold-Pressed Oils',
    metaDescription:
      'Farm-linked honey, bilona ghee and wooden-ghani oils — honest labels, sealed fresh, delivered across India.',
    socialLinks: {
      instagram: 'https://instagram.com/hexbee',
    },
    googleShoppingEnabled: true,
    salesChannel: 'ONLINE',
    ecommerceWarehouseId: warehouse.id,
    isLive: true,
    codEnabled: true,
    codHandlingCharge: 0,
    freeShippingMin: 999,
    shippingFee: 79,
  };

  await prisma.storeSettings.upsert({
    where: { tenantId: tenant.id },
    update: brandCopy,
    create: {
      tenantId: tenant.id,
      ...brandCopy,
      currency: 'INR',
    },
  });

  const categoryBySlug = new Map<string, string>();
  for (const cat of CATEGORIES) {
    const row = await prisma.storeCategory.upsert({
      where: { tenantId_slug: { tenantId: tenant.id, slug: cat.slug } },
      update: {
        name: cat.name,
        description: cat.description,
        image: cat.image,
        sortOrder: cat.sortOrder,
        active: true,
      },
      create: {
        tenantId: tenant.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        image: cat.image,
        sortOrder: cat.sortOrder,
      },
    });
    categoryBySlug.set(cat.slug, row.id);
  }

  for (const p of PRODUCTS) {
    const categoryId = categoryBySlug.get(p.categorySlug);
    if (!categoryId) continue;
    await prisma.storeProduct.upsert({
      where: { tenantId_slug: { tenantId: tenant.id, slug: p.slug } },
      update: {
        name: p.name,
        description: p.description,
        price: p.price,
        compareAt: p.compareAt ?? null,
        stock: p.stock,
        image: p.image,
        featured: p.featured,
        active: true,
        categoryId,
        weight: p.weight,
        unit: p.unit,
        brand: 'HexBee',
        googleProductCategory: GOOGLE_GROCERY,
        metaTitle: `${p.name} | HexBee`,
        metaDescription: p.description.slice(0, 160),
        tags: ['honey', 'ghee', 'cold-pressed', 'natural', 'hexbee'],
      },
      create: {
        tenantId: tenant.id,
        categoryId,
        name: p.name,
        slug: p.slug,
        sku: `HXB-${p.slug.slice(0, 12).toUpperCase()}`,
        description: p.description,
        price: p.price,
        compareAt: p.compareAt ?? null,
        stock: p.stock,
        image: p.image,
        featured: p.featured,
        weight: p.weight,
        unit: p.unit,
        brand: 'HexBee',
        googleProductCategory: GOOGLE_GROCERY,
        metaTitle: `${p.name} | HexBee`,
        metaDescription: p.description.slice(0, 160),
        tags: ['honey', 'ghee', 'cold-pressed', 'natural', 'hexbee'],
      },
    });
  }

  const heroImage =
    'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=1600&q=80';
  const existingHero = await prisma.storeBanner.findFirst({
    where: { tenantId: tenant.id, placement: 'HOME_HERO' },
  });
  if (existingHero) {
    await prisma.storeBanner.update({
      where: { id: existingHero.id },
      data: {
        title: 'Nature’s gold. From hive to kitchen.',
        subtitle:
          'Raw honey, bilona ghee & cold-pressed oils — traceable batches, no shortcuts.',
        image: heroImage,
        linkUrl: '/products',
        active: true,
      },
    });
  } else {
    await prisma.storeBanner.create({
      data: {
        tenantId: tenant.id,
        title: 'Nature’s gold. From hive to kitchen.',
        subtitle:
          'Raw honey, bilona ghee & cold-pressed oils — traceable batches, no shortcuts.',
        image: heroImage,
        linkUrl: '/products',
        placement: 'HOME_HERO',
        sortOrder: 0,
        active: true,
      },
    });
  }

  await prisma.storeCoupon.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'HONEY10' } },
    update: {
      active: true,
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 599,
      maxDiscount: 200,
    },
    create: {
      tenantId: tenant.id,
      code: 'HONEY10',
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 599,
      maxDiscount: 200,
      usageLimit: 5000,
      active: true,
    },
  });

  console.log('✅ HexBee ready');
  console.log(`   Tenant: ${tenant.id} (ACTIVE) — industry ECOMMERCE`);
  console.log(`   Store slug: ${HEX.storeSlug} · domain https://${HEX.customDomain}`);
  console.log(`   Admin: mobile ${HEX.adminMobile} / MPIN ${HEX.mpin}`);
  console.log(`   Admin: email ${HEX.email} / password ${HEX.password}`);
  console.log(`   Catalog: ${CATEGORIES.length} categories, ${PRODUCTS.length} products`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
