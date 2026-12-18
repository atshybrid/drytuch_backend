/**
 * Coimbatore Cafes — owner login for web + mobile cafe desk.
 *
 *   pnpm --filter @gumasta/database db:seed-cafe-coimbatore
 *
 * Prod: bash scripts/cafe-prod-seed-coimbatore.sh
 */
import { EntityStatus, PrismaClient, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { loadRootEnv } from './load-env';

loadRootEnv();

const prisma = new PrismaClient();

const TENANT_EMAIL = 'coimbatore.cafes@gumasta.prod';
const OWNER_MOBILE = '7997991040';
const MPIN = '1040';
const BUSINESS_NAME = 'Coimbatore Cafes';
const SLUG = 'coimbatore-cafes';
const CUSTOM_DOMAIN = 'cafe.amoghnya.in';

const CAFE_PERMISSION_CODES = [
  'cafe.read',
  'cafe.manage',
  'cafe.billing',
  'cafe.passes',
  'cafe.inventory',
  'cafe.inventory.consume',
  'cafe.staff',
  'cafe.cash.read',
  'cafe.cash.shift',
  'cafe.cash.manage',
  'cafe.cash.approve',
  'cafe.expense.read',
  'cafe.expense.manage',
  'cafe.expense.approve',
  'cafe.purchase.read',
  'cafe.purchase.create',
  'cafe.purchase.approve',
  'cafe.purchase.receive',
  'tenant.read',
  'tenant.update',
  'identity.user.create',
  'identity.user.read',
  'accounting.gstr1.read',
  'accounting.ca.manage',
];

async function ensureCafeIndustry() {
  const industry = await prisma.industry.findFirst({
    where: { code: 'CAFE_OFFICE', deletedAt: null },
  });
  if (!industry) {
    throw new Error('CAFE_OFFICE industry missing — run cafe migrations / base seed first');
  }
  return industry;
}

export async function seedCafeCoimbatoreTenant() {
  const industry = await ensureCafeIndustry();
  const mpinHash = await bcrypt.hash(MPIN, 12);
  const passwordHash = await bcrypt.hash('ChangeMe@2026', 12);

  const permissionRows = await prisma.permission.findMany({
    where: { code: { in: CAFE_PERMISSION_CODES } },
  });
  const permissionByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

  const existingSlug = await prisma.cafeSettings.findUnique({ where: { slug: SLUG } });
  if (existingSlug) {
    console.log(`✅ Cafe tenant already exists: ${SLUG} (${existingSlug.tenantId})`);
    await prisma.cafeSettings.update({
      where: { tenantId: existingSlug.tenantId },
      data: {
        cafeName: BUSINESS_NAME,
        customDomain: CUSTOM_DOMAIN,
        phone: OWNER_MOBILE,
        email: TENANT_EMAIL,
      },
    });
    await attachOwner(existingSlug.tenantId, mpinHash, passwordHash, permissionByCode);
    return;
  }

  const domainTaken = await prisma.cafeSettings.findFirst({
    where: { customDomain: CUSTOM_DOMAIN, slug: { not: SLUG } },
  });
  if (domainTaken) {
    throw new Error(
      `customDomain ${CUSTOM_DOMAIN} already used by slug "${domainTaken.slug}" — clear it first or pick another host`,
    );
  }

  let tenant = await prisma.tenant.findFirst({
    where: { email: TENANT_EMAIL, deletedAt: null },
  });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        industryId: industry.id,
        businessName: BUSINESS_NAME,
        mobile: OWNER_MOBILE,
        email: TENANT_EMAIL,
        status: EntityStatus.ACTIVE,
      },
    });
  } else {
    tenant = await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        industryId: industry.id,
        businessName: BUSINESS_NAME,
        mobile: OWNER_MOBILE,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const freePlan = await prisma.plan.findFirst({ where: { code: 'FREE_TEST' } });
  if (freePlan) {
    const existingSub = await prisma.subscription.findFirst({ where: { tenantId: tenant.id } });
    if (!existingSub) {
      await prisma.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: freePlan.id,
          status: 'ACTIVE',
          startDate: new Date(),
        },
      });
    }
  }

  let adminRole = await prisma.role.findFirst({
    where: { tenantId: tenant.id, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!adminRole) {
    adminRole = await prisma.role.create({
      data: { tenantId: tenant.id, name: 'Admin', code: 'TENANT_ADMIN', isSystem: true },
    });
  }
  for (const code of CAFE_PERMISSION_CODES) {
    const permissionId = permissionByCode.get(code);
    if (!permissionId) continue;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId } },
      update: {},
      create: { roleId: adminRole.id, permissionId },
    });
  }

  await prisma.cafeSettings.create({
    data: {
      tenantId: tenant.id,
      cafeName: BUSINESS_NAME,
      slug: SLUG,
      customDomain: CUSTOM_DOMAIN,
      tagline: 'Token billing · KOT · meal passes',
      phone: OWNER_MOBILE,
      email: TENANT_EMAIL,
      primaryColor: '#B45309',
      accentColor: '#F59E0B',
      billingMode: 'TOKEN',
      autoKotOnOrder: true,
      tokenResetDaily: true,
      openTime: '07:00',
      closeTime: '22:00',
    },
  });

  const catCount = await prisma.cafeMenuCategory.count({ where: { tenantId: tenant.id } });
  if (catCount === 0) {
    for (const c of [
      { name: 'Breakfast', slug: 'breakfast', mealSlot: 'BREAKFAST', sortOrder: 1 },
      { name: 'Lunch', slug: 'lunch', mealSlot: 'LUNCH', sortOrder: 2 },
      { name: 'Snacks', slug: 'snacks', mealSlot: 'SNACK', sortOrder: 3 },
      { name: 'Beverages', slug: 'beverages', mealSlot: 'ANY', sortOrder: 4 },
    ]) {
      await prisma.cafeMenuCategory.create({
        data: { tenantId: tenant.id, ...c, isActive: true },
      });
    }
  }

  await attachOwner(tenant.id, mpinHash, passwordHash, permissionByCode);

  console.log('✅ Coimbatore Cafes tenant ready');
  console.log(`   Tenant: ${BUSINESS_NAME} (${tenant.id})`);
  console.log(`   Web: https://${CUSTOM_DOMAIN}/cafe/login`);
  console.log(`   Owner mobile: ${OWNER_MOBILE}  MPIN: ${MPIN}`);
  console.log(`   Slug: ${SLUG} (also {slug}.gumasta.amoghnya.in)`);
}

async function attachOwner(
  tenantId: string,
  mpinHash: string,
  passwordHash: string,
  permissionByCode: Map<string, string>,
) {
  const adminRole = await prisma.role.findFirst({
    where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!adminRole) throw new Error('TENANT_ADMIN role missing');

  const existing = await prisma.user.findFirst({ where: { mobile: OWNER_MOBILE, deletedAt: null } });
  if (existing?.tenantId && existing.tenantId !== tenantId) {
    console.warn(
      `⚠️ Re-homing ${OWNER_MOBILE} from tenant ${existing.tenantId} → Coimbatore Cafes (${tenantId})`,
    );
  }

  const existingUser = await prisma.user.findFirst({
    where: { mobile: OWNER_MOBILE, deletedAt: null },
  });
  const user = existingUser
    ? await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          mpinHash,
          tenantId,
          email: 'owner@coimbatore.cafes',
          firstName: 'Cafe',
          lastName: 'Owner',
          userType: UserType.TENANT,
          status: EntityStatus.ACTIVE,
          mpinMustChange: false,
        },
      })
    : await prisma.user.create({
        data: {
          mobile: OWNER_MOBILE,
          email: 'owner@coimbatore.cafes',
          mpinHash,
          passwordHash,
          firstName: 'Cafe',
          lastName: 'Owner',
          userType: UserType.TENANT,
          tenantId,
          status: EntityStatus.ACTIVE,
        },
      });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: adminRole.id } },
    update: {},
    create: { userId: user.id, roleId: adminRole.id },
  });

  const staff = await prisma.cafeStaff.findFirst({ where: { tenantId, mobile: OWNER_MOBILE } });
  if (staff) {
    await prisma.cafeStaff.update({
      where: { id: staff.id },
      data: { name: 'Cafe Owner', role: 'ADMIN', isActive: true },
    });
  } else {
    await prisma.cafeStaff.create({
      data: {
        tenantId,
        mobile: OWNER_MOBILE,
        name: 'Cafe Owner',
        role: 'ADMIN',
      },
    });
  }

  void permissionByCode;
}

seedCafeCoimbatoreTenant()
  .catch((e) => {
    console.error('❌ seed-cafe-coimbatore failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
