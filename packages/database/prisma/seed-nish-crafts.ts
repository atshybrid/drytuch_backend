/**
 * Nish Crafts — home décor ecommerce bootstrap.
 * Activates tenant, provisions admin, store branding, categories, products, banners.
 *
 * Run: pnpm --filter @gumasta/database db:seed-nish-crafts
 * Finds tenant by businessName "Nish Crafts" or mobile 9182859932.
 */
import { PrismaClient, EntityStatus, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const TENANT_MOBILE = '9182859932';
const ADMIN_MOBILE = '9182859932';
const ADMIN_MPIN = '1947';
const ADMIN_EMAIL = 'nishcrafts@gmail.com';
const ADMIN_PASSWORD = 'Store@1947';
const STORE_SLUG = 'nishcrafts';
const CUSTOM_DOMAIN = 'nishcrafts.in';

const GOOGLE_HOME_DECOR = 'Home & Garden > Decor';

const CATEGORIES = [
  {
    slug: 'wall-decor',
    name: 'Wall Decor',
    description: 'Art prints, mirrors & wall hangings',
    sortOrder: 1,
    image: 'https://images.unsplash.com/photo-1513519245088-0e12902e35a6?w=800',
  },
  {
    slug: 'lighting',
    name: 'Lighting',
    description: 'Lamps, lanterns & ambient lights',
    sortOrder: 2,
    image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=800',
  },
  {
    slug: 'textiles',
    name: 'Textiles',
    description: 'Cushions, throws & soft furnishings',
    sortOrder: 3,
    image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800',
  },
  {
    slug: 'tabletop',
    name: 'Tabletop',
    description: 'Vases, trays & dining accents',
    sortOrder: 4,
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800',
  },
  {
    slug: 'planters',
    name: 'Planters',
    description: 'Pots, stands & green décor',
    sortOrder: 5,
    image: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?w=800',
  },
];

const PRODUCTS = [
  {
    slug: 'handwoven-wall-macramé',
    name: 'Handwoven Wall Macramé',
    categorySlug: 'wall-decor',
    description: 'Boho cotton macramé wall hanging — handmade for living rooms & entryways.',
    price: 1499,
    compareAt: 1899,
    stock: 40,
    featured: true,
    image: 'https://images.unsplash.com/photo-1615529328331-f8917597711f?w=800',
    googleProductCategory: GOOGLE_HOME_DECOR,
  },
  {
    slug: 'brass-sun-mirror',
    name: 'Brass Sun Mirror',
    categorySlug: 'wall-decor',
    description: 'Statement sunburst mirror in antique brass finish.',
    price: 2499,
    compareAt: 2999,
    stock: 25,
    featured: true,
    image: 'https://images.unsplash.com/photo-1618220179428-22790b461013?w=800',
    googleProductCategory: GOOGLE_HOME_DECOR,
  },
  {
    slug: 'ceramic-table-lamp',
    name: 'Ceramic Table Lamp',
    categorySlug: 'lighting',
    description: 'Matte ceramic base with linen shade — warm evening light.',
    price: 2199,
    compareAt: 2599,
    stock: 35,
    featured: true,
    image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=800',
    googleProductCategory: 'Home & Garden > Lighting > Lamps',
  },
  {
    slug: 'rattan-pendant-shade',
    name: 'Rattan Pendant Shade',
    categorySlug: 'lighting',
    description: 'Natural rattan pendant for dining & reading corners.',
    price: 1799,
    stock: 30,
    featured: false,
    image: 'https://images.unsplash.com/photo-1524484485239-1e4c8f0e1c2a?w=800',
    googleProductCategory: 'Home & Garden > Lighting',
  },
  {
    slug: 'linen-cushion-set',
    name: 'Linen Cushion Cover Set (2)',
    categorySlug: 'textiles',
    description: 'Stone-washed linen covers — insert not included. 45×45 cm.',
    price: 999,
    compareAt: 1299,
    stock: 80,
    featured: true,
    image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800',
    googleProductCategory: 'Home & Garden > Decor > Throw Pillows',
  },
  {
    slug: 'cotton-throw-blanket',
    name: 'Cotton Throw Blanket',
    categorySlug: 'textiles',
    description: 'Soft woven throw for sofas and beds — earth tones.',
    price: 1299,
    stock: 50,
    featured: false,
    image: 'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=800',
    googleProductCategory: 'Home & Garden > Linens & Bedding',
  },
  {
    slug: 'terracotta-vase-set',
    name: 'Terracotta Vase Set',
    categorySlug: 'tabletop',
    description: 'Set of 2 hand-finished terracotta vases for dried florals.',
    price: 899,
    compareAt: 1099,
    stock: 45,
    featured: true,
    image: 'https://images.unsplash.com/photo-1578500494198-246f612d3b3d?w=800',
    googleProductCategory: GOOGLE_HOME_DECOR,
  },
  {
    slug: 'mango-wood-tray',
    name: 'Mango Wood Serving Tray',
    categorySlug: 'tabletop',
    description: 'Solid mango wood tray with brass handles — coffee table ready.',
    price: 1599,
    stock: 28,
    featured: false,
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800',
    googleProductCategory: 'Home & Garden > Kitchen & Dining',
  },
  {
    slug: 'cement-planter-medium',
    name: 'Cement Planter (Medium)',
    categorySlug: 'planters',
    description: 'Minimal cement planter with drainage — indoor plants.',
    price: 749,
    compareAt: 899,
    stock: 60,
    featured: true,
    image: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?w=800',
    googleProductCategory: 'Home & Garden > Lawn & Garden > Gardening > Pots & Planters',
  },
  {
    slug: 'hanging-macramé-planter',
    name: 'Hanging Macramé Planter',
    categorySlug: 'planters',
    description: 'Cotton hang planter for trailing greens — pot not included.',
    price: 649,
    stock: 55,
    featured: false,
    image: 'https://images.unsplash.com/photo-1463320726281-696a485928c7?w=800',
    googleProductCategory: 'Home & Garden > Lawn & Garden > Gardening > Pots & Planters',
  },
];

async function ensureAdmin(tenantId: string, businessName: string) {
  const mpinHash = await bcrypt.hash(ADMIN_MPIN, 12);
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  let role = await prisma.role.findFirst({
    where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        tenantId,
        name: 'Tenant Admin',
        code: 'TENANT_ADMIN',
        description: `Administrator for ${businessName}`,
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const storePerms = [
    'tenant.read',
    'tenant.update',
    'product.read',
    'product.create',
    'product.update',
    'product.delete',
    'order.read',
    'order.update',
  ];
  const permissions = await prisma.permission.findMany({
    where: { code: { in: storePerms } },
  });
  for (const perm of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
      update: {},
      create: { roleId: role.id, permissionId: perm.id },
    });
  }

  await prisma.user.updateMany({
    where: { mobile: ADMIN_MOBILE, tenantId: { not: tenantId }, deletedAt: null },
    data: { mobile: null },
  });

  const user = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {
      tenantId,
      mobile: ADMIN_MOBILE,
      mpinHash,
      passwordHash,
      firstName: 'Nish',
      lastName: 'Crafts',
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: ADMIN_EMAIL,
      mobile: ADMIN_MOBILE,
      mpinHash,
      passwordHash,
      firstName: 'Nish',
      lastName: 'Crafts',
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
  const tenant = await prisma.tenant.findFirst({
    where: {
      deletedAt: null,
      OR: [{ mobile: TENANT_MOBILE }, { businessName: { equals: 'Nish Crafts', mode: 'insensitive' } }],
    },
  });
  if (!tenant) {
    throw new Error('Nish Crafts tenant not found — create it in Super Admin first');
  }

  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { status: EntityStatus.ACTIVE },
  });

  // Free slug if another row holds nishcrafts
  const clash = await prisma.storeSettings.findFirst({
    where: { storeSlug: STORE_SLUG, tenantId: { not: tenant.id } },
  });
  if (clash) {
    await prisma.storeSettings.update({
      where: { id: clash.id },
      data: { storeSlug: `${STORE_SLUG}-old` },
    });
  }

  await prisma.storeSettings.upsert({
    where: { tenantId: tenant.id },
    update: {
      storeName: 'Nish Crafts',
      storeSlug: STORE_SLUG,
      customDomain: CUSTOM_DOMAIN,
      brandName: 'Nish Crafts',
      supportEmail: ADMIN_EMAIL,
      supportPhone: TENANT_MOBILE,
      primaryColor: '#2C2420',
      secondaryColor: '#C4A484',
      metaTitle: 'Nish Crafts — Handcrafted Home Decor',
      metaDescription:
        'Shop wall decor, lighting, textiles, tabletop & planters. Handcrafted pieces for modern Indian homes. Order on Instagram & Facebook Shop.',
      socialLinks: {
        instagram: 'https://instagram.com/nishcrafts',
        facebook: 'https://facebook.com/nishcrafts',
      },
      googleShoppingEnabled: true,
      googleAnalyticsId: 'G-96V8M98FD5',
      metaPixelId: '1616560050078753',
      metaCatalogEnabled: true,
      salesChannel: 'ECOMMERCE',
      isLive: true,
      codEnabled: true,
      codHandlingCharge: 50,
      prepaidDiscount: 50,
      freeShippingMin: 1000,
      shippingFee: 80,
      shippingTiers: [
        { min: 0, max: 999.99, type: 'FULL' },
        { min: 1000, max: null, type: 'FREE' },
      ],
    },
    create: {
      tenantId: tenant.id,
      storeName: 'Nish Crafts',
      storeSlug: STORE_SLUG,
      customDomain: CUSTOM_DOMAIN,
      brandName: 'Nish Crafts',
      supportEmail: ADMIN_EMAIL,
      supportPhone: TENANT_MOBILE,
      primaryColor: '#2C2420',
      secondaryColor: '#C4A484',
      metaTitle: 'Nish Crafts — Handcrafted Home Decor',
      metaDescription:
        'Shop wall decor, lighting, textiles, tabletop & planters. Handcrafted pieces for modern Indian homes.',
      socialLinks: {
        instagram: 'https://instagram.com/nishcrafts',
        facebook: 'https://facebook.com/nishcrafts',
      },
      googleShoppingEnabled: true,
      googleAnalyticsId: 'G-96V8M98FD5',
      metaPixelId: '1616560050078753',
      metaCatalogEnabled: true,
      salesChannel: 'ECOMMERCE',
      isLive: true,
      codEnabled: true,
      codHandlingCharge: 50,
      prepaidDiscount: 50,
      freeShippingMin: 1000,
      shippingFee: 80,
      shippingTiers: [
        { min: 0, max: 999.99, type: 'FULL' },
        { min: 1000, max: null, type: 'FREE' },
      ],
      currency: 'INR',
    },
  });

  await ensureAdmin(tenant.id, tenant.businessName);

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
        brand: 'Nish Crafts',
        googleProductCategory: p.googleProductCategory,
        metaTitle: `${p.name} | Nish Crafts`,
        metaDescription: p.description.slice(0, 160),
        tags: ['home-decor', 'instagram', 'facebook-shop'],
      },
      create: {
        tenantId: tenant.id,
        categoryId,
        name: p.name,
        slug: p.slug,
        sku: `NC-${p.slug.slice(0, 12).toUpperCase()}`,
        description: p.description,
        price: p.price,
        compareAt: p.compareAt ?? null,
        stock: p.stock,
        image: p.image,
        featured: p.featured,
        brand: 'Nish Crafts',
        googleProductCategory: p.googleProductCategory,
        metaTitle: `${p.name} | Nish Crafts`,
        metaDescription: p.description.slice(0, 160),
        tags: ['home-decor', 'instagram', 'facebook-shop'],
      },
    });
  }

  const reviewSeeds = [
    {
      slug: 'handwoven-wall-macramé',
      customerName: 'Priya S.',
      rating: 5,
      title: 'Beautiful craftsmanship',
      body: 'The macramé looks even better in person. Packaging was neat and delivery was on time.',
      location: 'Hyderabad',
      sortOrder: 0,
    },
    {
      slug: 'brass-sun-mirror',
      customerName: 'Ananya R.',
      rating: 5,
      title: 'Perfect for gifting',
      body: 'Ordered for a housewarming gift — everyone loved it. Quality feels premium.',
      location: 'Bengaluru',
      sortOrder: 0,
    },
    {
      slug: 'ceramic-table-lamp',
      customerName: 'Meera K.',
      rating: 4,
      title: 'Happy repeat customer',
      body: 'Second order from Nish Crafts. Consistent quality and easy returns if needed.',
      location: 'Pune',
      sortOrder: 0,
    },
  ];

  for (const r of reviewSeeds) {
    const product = await prisma.storeProduct.findFirst({
      where: { tenantId: tenant.id, slug: r.slug },
      select: { id: true },
    });
    if (!product) continue;
    const exists = await prisma.storeProductReview.findFirst({
      where: {
        tenantId: tenant.id,
        productId: product.id,
        customerName: r.customerName,
      },
    });
    if (exists) continue;
    await prisma.storeProductReview.create({
      data: {
        tenantId: tenant.id,
        productId: product.id,
        customerName: r.customerName,
        rating: r.rating,
        title: r.title,
        body: r.body,
        location: r.location,
        sortOrder: r.sortOrder,
        published: true,
      },
    });
  }

  const heroImage = 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=1400';
  const existingHero = await prisma.storeBanner.findFirst({
    where: { tenantId: tenant.id, placement: 'HOME_HERO' },
  });
  if (existingHero) {
    await prisma.storeBanner.update({
      where: { id: existingHero.id },
      data: {
        title: 'Home, handcrafted',
        subtitle: 'Wall decor, lighting & soft furnishings — shop Instagram & Facebook ready.',
        image: heroImage,
        linkUrl: '/products',
        active: true,
      },
    });
  } else {
    await prisma.storeBanner.create({
      data: {
        tenantId: tenant.id,
        title: 'Home, handcrafted',
        subtitle: 'Wall decor, lighting & soft furnishings — shop Instagram & Facebook ready.',
        image: heroImage,
        linkUrl: '/products',
        placement: 'HOME_HERO',
        sortOrder: 0,
        active: true,
      },
    });
  }

  await prisma.storeCoupon.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'WELCOME10' } },
    update: {
      active: true,
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 799,
      maxDiscount: 300,
    },
    create: {
      tenantId: tenant.id,
      code: 'WELCOME10',
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 799,
      maxDiscount: 300,
      usageLimit: 2000,
      active: true,
    },
  });

  console.log('✅ Nish Crafts ready');
  console.log(`   Tenant: ${tenant.id} (ACTIVE)`);
  console.log(`   Store: https://${CUSTOM_DOMAIN}  (slug=${STORE_SLUG})`);
  console.log(`   Admin: https://${CUSTOM_DOMAIN}/admin/login`);
  console.log(`   Admin: mobile ${ADMIN_MOBILE} / MPIN ${ADMIN_MPIN}`);
  console.log(`   Admin: email ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`   Google feed: /api/feeds/google-shopping.xml?slug=${STORE_SLUG}`);
  console.log(`   Meta feed:   /api/feeds/meta-catalog.csv?slug=${STORE_SLUG}`);
  console.log(`   Catalog: ${CATEGORIES.length} categories, ${PRODUCTS.length} products`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
