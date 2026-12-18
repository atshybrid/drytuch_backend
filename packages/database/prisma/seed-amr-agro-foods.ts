/**
 * AMR Agro Foods — farm manufacturing + ecommerce + physical store bootstrap.
 *
 * Industry: ECOMMERCE with modules storefront / inventory / manufacture
 * salesChannel: HYBRID (online shop + store)
 * Domain: amragrofoods.com (production) · amragrofoods.amoghnya.in (demo fallback)
 *
 * Run: pnpm --filter @gumasta/database db:seed-amr-agro-foods
 * Requires: pnpm db:seed (ECOMMERCE industry)
 */
import { PrismaClient, EntityStatus, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const AMR = {
  industryCode: 'ECOMMERCE',
  businessName: 'AMR Agro Foods',
  email: 'admin@amragrofoods.com',
  tenantMobile: '7997778977',
  adminMobile: '7997778977',
  mpin: '8977',
  password: 'AmrAgro@2026',
  storeSlug: 'amragrofoods',
  customDomain: 'amragrofoods.com',
};

const INDUSTRY_MODULES = [
  'storefront',
  'inventory',
  'catalog',
  'sales',
  'purchase',
  'partner',
  'manufacture',
  'digital_marketing',
  'accounting',
  'ai',
];

const GOOGLE_GROCERY = 'Food, Beverages & Tobacco > Food Items';

const CATEGORIES = [
  {
    slug: 'spices',
    name: 'Spices',
    description: 'Direct from farmers — hygienically processed',
    sortOrder: 1,
    image: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=800&q=80',
  },
  {
    slug: 'millets',
    name: 'Millets',
    description: 'Coming soon — farm-linked grains',
    sortOrder: 2,
    image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&q=80',
  },
  {
    slug: 'pulses',
    name: 'Pulses',
    description: 'Coming soon — carefully selected dals',
    sortOrder: 3,
    image: 'https://images.unsplash.com/photo-1585997013568-6bdc8adcb772?w=800&q=80',
  },
];

const PRODUCTS = [
  {
    slug: 'guntur-chilli-powder-250g',
    name: 'Chilli Powder',
    categorySlug: 'spices',
    description:
      'Farm-sourced Guntur chilli, sun-dried and ground hygienically — bold colour, clean heat.',
    price: 89,
    compareAt: null as number | null,
    stock: 400,
    featured: true,
    weight: 250,
    unit: 'g',
    image: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=800&q=80',
  },
  {
    slug: 'farm-turmeric-powder-250g',
    name: 'Turmeric Powder',
    categorySlug: 'spices',
    description:
      'High-curcumin turmeric from partner farms — natural colour, no artificial brighteners.',
    price: 79,
    compareAt: null as number | null,
    stock: 420,
    featured: true,
    weight: 250,
    unit: 'g',
    image: 'https://images.unsplash.com/photo-1615485500704-8e990f9900f7?w=800&q=80',
  },
  {
    slug: 'garam-masala-100g',
    name: 'Garam Masala',
    categorySlug: 'spices',
    description:
      'A balanced, aromatic blend — carefully roasted and ground for everyday Indian cooking.',
    price: 99,
    compareAt: null as number | null,
    stock: 350,
    featured: true,
    weight: 100,
    unit: 'g',
    image: 'https://images.unsplash.com/photo-1596797038530-2c107229654b?w=800&q=80',
  },
  {
    slug: 'sambar-masala-100g',
    name: 'Sambar Masala',
    categorySlug: 'spices',
    description:
      'Home-style sambar powder with clean spice notes — hygienically packed for your kitchen.',
    price: 95,
    compareAt: null as number | null,
    stock: 360,
    featured: true,
    weight: 100,
    unit: 'g',
    image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=800&q=80',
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
        name: 'AMR Mill & Farms',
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
        name: 'Main Store & Mill',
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
        name: 'Mill Warehouse',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  return { bu, branch, warehouse };
}

async function ensureAdmin(tenantId: string) {
  const mpinHash = await bcrypt.hash(AMR.mpin, 12);
  const passwordHash = await bcrypt.hash(AMR.password, 12);

  let role = await prisma.role.findFirst({
    where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        tenantId,
        name: 'Tenant Admin',
        code: 'TENANT_ADMIN',
        description: `Administrator for ${AMR.businessName}`,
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
      mobile: AMR.adminMobile,
      email: { not: AMR.email },
      deletedAt: null,
    },
    data: { mobile: null },
  });

  const user = await prisma.user.upsert({
    where: { email: AMR.email },
    update: {
      tenantId,
      mobile: AMR.adminMobile,
      mpinHash,
      passwordHash,
      firstName: 'AMR',
      lastName: 'Admin',
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: AMR.email,
      mobile: AMR.adminMobile,
      mpinHash,
      passwordHash,
      firstName: 'AMR',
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
    where: { code: AMR.industryCode, deletedAt: null },
  });
  if (!industry) {
    throw new Error(`Industry ${AMR.industryCode} not found — run pnpm db:seed first`);
  }

  await ensureIndustryModules(industry.id);

  const existing = await prisma.tenant.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { email: AMR.email },
        { mobile: AMR.tenantMobile },
        { businessName: { equals: AMR.businessName, mode: 'insensitive' } },
      ],
    },
  });

  const tenant = existing
    ? await prisma.tenant.update({
        where: { id: existing.id },
        data: {
          businessName: AMR.businessName,
          mobile: AMR.tenantMobile,
          email: AMR.email,
          industryId: industry.id,
          status: EntityStatus.ACTIVE,
        },
      })
    : await prisma.tenant.create({
        data: {
          industryId: industry.id,
          businessName: AMR.businessName,
          mobile: AMR.tenantMobile,
          email: AMR.email,
          status: EntityStatus.ACTIVE,
        },
      });

  const { warehouse } = await ensureOrg(tenant.id);
  await ensureAdmin(tenant.id);

  const clash = await prisma.storeSettings.findFirst({
    where: {
      OR: [
        { storeSlug: AMR.storeSlug, tenantId: { not: tenant.id } },
        { customDomain: AMR.customDomain, tenantId: { not: tenant.id } },
      ],
    },
  });
  if (clash) {
    await prisma.storeSettings.update({
      where: { id: clash.id },
      data: {
        storeSlug:
          clash.storeSlug === AMR.storeSlug
            ? `${AMR.storeSlug}-old`
            : clash.storeSlug,
        customDomain:
          clash.customDomain === AMR.customDomain
            ? null
            : clash.customDomain,
      },
    });
  }

  const brandCopy = {
    storeName: 'AMR Agro Foods',
    storeSlug: AMR.storeSlug,
    customDomain: AMR.customDomain,
    brandName: 'AMR Agro Foods',
    supportEmail: AMR.email,
    supportPhone: AMR.adminMobile,
    primaryColor: '#1B4332',
    secondaryColor: '#D4A017',
    metaTitle: 'AMR Agro Foods — From Farmer to Kitchen',
    metaDescription:
      'Direct procurement from farmers. Natural, hygienically processed spices — chilli, turmeric, garam masala & sambar masala.',
    socialLinks: {
      instagram: 'https://instagram.com/amragrofoods',
      facebook: 'https://facebook.com/amragrofoods',
    },
    googleShoppingEnabled: true,
    salesChannel: 'HYBRID',
    ecommerceWarehouseId: warehouse.id,
    isLive: true,
    codEnabled: true,
    codHandlingCharge: 0,
    freeShippingMin: 799,
    shippingFee: 59,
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
        brand: 'AMR Agro Foods',
        googleProductCategory: GOOGLE_GROCERY,
        metaTitle: `${p.name} | AMR Agro Foods`,
        metaDescription: p.description.slice(0, 160),
        tags: ['spices', 'farm-direct', 'premium', 'agro'],
      },
      create: {
        tenantId: tenant.id,
        categoryId,
        name: p.name,
        slug: p.slug,
        sku: `AMR-${p.slug.slice(0, 14).toUpperCase()}`,
        description: p.description,
        price: p.price,
        compareAt: p.compareAt ?? null,
        stock: p.stock,
        image: p.image,
        featured: p.featured,
        weight: p.weight,
        unit: p.unit,
        brand: 'AMR Agro Foods',
        googleProductCategory: GOOGLE_GROCERY,
        metaTitle: `${p.name} | AMR Agro Foods`,
        metaDescription: p.description.slice(0, 160),
        tags: ['spices', 'farm-direct', 'premium', 'agro'],
      },
    });
  }

  // Keep catalog focused on current spice line
  await prisma.storeProduct.updateMany({
    where: {
      tenantId: tenant.id,
      slug: { notIn: PRODUCTS.map((p) => p.slug) },
      active: true,
    },
    data: { active: false, featured: false },
  });

  const heroImage =
    'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1600';
  const existingHero = await prisma.storeBanner.findFirst({
    where: { tenantId: tenant.id, placement: 'HOME_HERO' },
  });
  if (existingHero) {
    await prisma.storeBanner.update({
      where: { id: existingHero.id },
      data: {
        title: 'Farm Fresh Spices. Direct From Farmers.',
        subtitle:
          'We source directly from trusted farmers, carefully process every batch, and deliver authentic flavour to your kitchen.',
        image: heroImage,
        linkUrl: '/products',
        active: true,
      },
    });
  } else {
    await prisma.storeBanner.create({
      data: {
        tenantId: tenant.id,
        title: 'Farm Fresh Spices. Direct From Farmers.',
        subtitle:
          'We source directly from trusted farmers, carefully process every batch, and deliver authentic flavour to your kitchen.',
        image: heroImage,
        linkUrl: '/products',
        placement: 'HOME_HERO',
        sortOrder: 0,
        active: true,
      },
    });
  }

  await prisma.storeCoupon.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'FARM10' } },
    update: {
      active: true,
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 499,
      maxDiscount: 150,
    },
    create: {
      tenantId: tenant.id,
      code: 'FARM10',
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 499,
      maxDiscount: 150,
      usageLimit: 2000,
      active: true,
    },
  });

  console.log('✅ AMR Agro Foods ready');
  console.log(`   Tenant: ${tenant.id} (ACTIVE) — industry ECOMMERCE`);
  console.log(
    `   Modules: ${INDUSTRY_MODULES.join(', ')} (ecommerce storefront + store + manufacture)`,
  );
  console.log(`   Store: https://${AMR.customDomain}  (slug=${AMR.storeSlug})`);
  console.log(`   Channel: HYBRID (ecommerce + physical store)`);
  console.log(`   Admin login: mobile ${AMR.adminMobile} / MPIN ${AMR.mpin}`);
  console.log(`   Admin login: email ${AMR.email} / password ${AMR.password}`);
  console.log(`   Store LIVE: isLive=true · domain https://${AMR.customDomain}`);
  console.log(`   Catalog: ${CATEGORIES.length} categories, ${PRODUCTS.length} products`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
