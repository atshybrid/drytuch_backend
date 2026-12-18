/**
 * DryTuch D2C storefront catalog — categories + products for ecommerce APIs.
 * Run: pnpm db:seed-drytuch-store
 * Requires: pnpm db:seed-drytuch first
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const TENANT_MOBILE = '9100100005';

const CATEGORIES = [
  {
    slug: 'dry-vegetables',
    name: 'Dry Vegetables',
    description: 'Naturally sun-dried vegetables',
    sortOrder: 1,
    image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=400',
  },
  {
    slug: 'dry-fruits',
    name: 'Dry Fruits',
    description: 'Premium nuts and dried fruits',
    sortOrder: 2,
    image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=400',
  },
  {
    slug: 'dry-meat',
    name: 'Dry Meat',
    description: 'Traditional dried meat delicacies',
    sortOrder: 3,
    image: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=400',
  },
];

const PRODUCTS = [
  {
    slug: 'premium-almonds',
    name: 'Premium Almonds',
    categorySlug: 'dry-fruits',
    description: 'Handpicked California almonds — crunchy and fresh.',
    price: 599,
    compareAt: 699,
    weight: 500,
    unit: 'g',
    stock: 100,
    featured: true,
    image: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=400',
  },
  {
    slug: 'kashmiri-walnuts',
    name: 'Kashmiri Walnuts',
    categorySlug: 'dry-fruits',
    description: 'Premium walnut kernels from Kashmir.',
    price: 750,
    compareAt: 850,
    weight: 500,
    unit: 'g',
    stock: 80,
    featured: true,
    image: 'https://images.unsplash.com/photo-1606923829579-0cb981a83e2e?w=400',
  },
  {
    slug: 'black-raisins',
    name: 'Black Raisins',
    categorySlug: 'dry-fruits',
    description: 'Sweet and juicy black raisins.',
    price: 299,
    compareAt: 349,
    weight: 500,
    unit: 'g',
    stock: 120,
    featured: false,
    image: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400',
  },
  {
    slug: 'dried-mango-slices',
    name: 'Dried Mango Slices',
    categorySlug: 'dry-fruits',
    description: 'Tangy Alphonso mango slices — no added sugar.',
    price: 349,
    weight: 250,
    unit: 'g',
    stock: 60,
    featured: true,
    image: 'https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=400',
  },
  {
    slug: 'sun-dried-tomatoes',
    name: 'Sun-Dried Tomatoes',
    categorySlug: 'dry-vegetables',
    description: 'Intense flavour sun-dried tomatoes.',
    price: 249,
    weight: 200,
    unit: 'g',
    stock: 50,
    featured: false,
    image: 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=400',
  },
  {
    slug: 'dried-methi-leaves',
    name: 'Dried Methi Leaves',
    categorySlug: 'dry-vegetables',
    description: 'Aromatic kasuri methi for curries.',
    price: 89,
    weight: 100,
    unit: 'g',
    stock: 200,
    featured: false,
    image: 'https://images.unsplash.com/photo-1592419044706-39796d40f98c?w=400',
  },
  {
    slug: 'dried-cluster-beans',
    name: 'Dried Cluster Beans',
    categorySlug: 'dry-vegetables',
    description: 'Traditional goruchikkudu — sun dried.',
    price: 149,
    weight: 250,
    unit: 'g',
    stock: 40,
    featured: false,
    image: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=400',
  },
  {
    slug: 'beef-jerky-traditional',
    name: 'Traditional Beef Jerky',
    categorySlug: 'dry-meat',
    description: 'Spiced and slow-dried beef jerky.',
    price: 449,
    compareAt: 499,
    weight: 200,
    unit: 'g',
    stock: 30,
    featured: true,
    image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=400',
  },
  {
    slug: 'chicken-sukka',
    name: 'Chicken Sukka',
    categorySlug: 'dry-meat',
    description: 'Coastal style dried chicken sukka.',
    price: 399,
    weight: 200,
    unit: 'g',
    stock: 25,
    featured: false,
    image: 'https://images.unsplash.com/photo-1601004890684-d8cbf643f5f2?w=400',
  },
];

async function main() {
  const tenant = await prisma.tenant.findFirst({
    where: { mobile: TENANT_MOBILE, deletedAt: null },
  });
  if (!tenant) {
    throw new Error(`Tenant ${TENANT_MOBILE} not found — run pnpm db:seed-drytuch first`);
  }

  await prisma.storeSettings.upsert({
    where: { tenantId: tenant.id },
    update: {
      storeName: 'DryTuch',
      storeSlug: 'drytuch',
      customDomain: 'shop.drytuch.com',
      supportEmail: tenant.email,
      supportPhone: tenant.mobile,
      freeShippingMin: 499,
      shippingFee: 49,
      isLive: true,
      primaryColor: '#1B4332',
      metaTitle: 'DryTuch — Premium Dried Foods',
      metaDescription: 'Shop dry fruits, vegetables and traditional dried foods.',
    },
    create: {
      tenantId: tenant.id,
      storeName: 'DryTuch',
      storeSlug: 'drytuch',
      customDomain: 'shop.drytuch.com',
      supportEmail: tenant.email,
      supportPhone: tenant.mobile,
      freeShippingMin: 499,
      shippingFee: 49,
      currency: 'INR',
      isLive: true,
      primaryColor: '#1B4332',
      metaTitle: 'DryTuch — Premium Dried Foods',
      metaDescription: 'Shop dry fruits, vegetables and traditional dried foods.',
    },
  });

  await prisma.storeCoupon.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'WELCOME10' } },
    update: { active: true, value: 10, type: 'PERCENT', maxDiscount: 150 },
    create: {
      tenantId: tenant.id,
      code: 'WELCOME10',
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 299,
      maxDiscount: 150,
      usageLimit: 1000,
      active: true,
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
        weight: p.weight,
        unit: p.unit,
        stock: p.stock,
        image: p.image,
        featured: p.featured,
        active: true,
        categoryId,
      },
      create: {
        tenantId: tenant.id,
        categoryId,
        name: p.name,
        slug: p.slug,
        description: p.description,
        price: p.price,
        compareAt: p.compareAt ?? null,
        weight: p.weight,
        unit: p.unit,
        stock: p.stock,
        image: p.image,
        featured: p.featured,
      },
    });
  }

  // Home hero banner (dynamic — override image/title from admin)
  const existingHero = await prisma.storeBanner.findFirst({
    where: { tenantId: tenant.id, placement: 'HOME_HERO' },
  });
  if (existingHero) {
    await prisma.storeBanner.update({
      where: { id: existingHero.id },
      data: {
        title: 'Pure from our farms, natural for your family.',
        subtitle:
          'Carefully handpicked, sun-dried and packed with purity. Dry Vegetables, Dry Fruits & Dehydrated Meat.',
        image: '/hero/farm-sun-dry.png',
        linkUrl: '/products',
        active: true,
        sortOrder: 0,
      },
    });
  } else {
    await prisma.storeBanner.create({
      data: {
        tenantId: tenant.id,
        title: 'Pure from our farms, natural for your family.',
        subtitle:
          'Carefully handpicked, sun-dried and packed with purity. Dry Vegetables, Dry Fruits & Dehydrated Meat.',
        image: '/hero/farm-sun-dry.png',
        linkUrl: '/products',
        placement: 'HOME_HERO',
        sortOrder: 0,
        active: true,
      },
    });
  }

  console.log(`✅ DryTuch store catalog: ${CATEGORIES.length} categories, ${PRODUCTS.length} products`);
  console.log(`   Settings: storeSlug=drytuch, domain=shop.drytuch.com`);
  console.log(`   Hero: HOME_HERO banner → /hero/farm-sun-dry.png`);
  console.log(`   Coupon: WELCOME10 (10% off)`);
  console.log(`   Test: GET http://localhost:3000/api/store/config`);
  console.log(`   Test: GET http://localhost:3000/api/products`);
  console.log(`   Admin: GET http://localhost:3000/api/admin/dashboard`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
