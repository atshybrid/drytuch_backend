/**
 * Production Master Cafe tenant — staff logins for mobile app.
 *
 *   pnpm --filter @gumasta/database db:seed-cafe-master
 */
import { PrismaClient, EntityStatus, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { loadRootEnv } from './load-env';

loadRootEnv();

const prisma = new PrismaClient();

const TENANT_EMAIL = 'master.cafe@gumasta.prod';
const TENANT_MOBILE = '9118191991';
const MPIN = '2026';
const BUSINESS_NAME = 'C3 Cafe Coimbatore';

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

const STAFF = [
  {
    mobile: '9118191991',
    email: 'admin@master.cafe',
    firstName: 'Cafe',
    lastName: 'Admin',
    roleCode: 'TENANT_ADMIN',
  },
  {
    mobile: '9502337775',
    email: 'manager@master.cafe',
    firstName: 'Cafe',
    lastName: 'Manager',
    roleCode: 'CAFE_MANAGER',
  },
  {
    mobile: '9848662521',
    email: 'biller@master.cafe',
    firstName: 'Counter',
    lastName: 'Biller',
    roleCode: 'CAFE_COUNTER',
  },
  {
    mobile: '9573704087',
    email: 'kitchen@master.cafe',
    firstName: 'Kitchen',
    lastName: 'Staff',
    roleCode: 'CAFE_KITCHEN',
  },
] as const;

const CAFE_ROLE_DEFS: Record<string, { name: string; perms: string[] }> = {
  CAFE_MANAGER: {
    name: 'Cafe Manager',
    perms: [
      'cafe.read',
      'cafe.manage',
      'cafe.billing',
      'cafe.passes',
      'cafe.inventory',
      'cafe.staff',
      'cafe.purchase.read',
      'cafe.purchase.create',
      'cafe.purchase.approve',
      'cafe.purchase.receive',
      'cafe.cash.read',
      'cafe.cash.shift',
      'cafe.cash.manage',
      'cafe.cash.approve',
      'cafe.expense.read',
      'cafe.expense.manage',
      'cafe.expense.approve',
      'tenant.read',
      'identity.user.create',
      'identity.user.read',
      'accounting.gstr1.read',
      'accounting.ca.manage',
    ],
  },
  CAFE_COUNTER: {
    name: 'Counter Staff',
    perms: ['cafe.read', 'cafe.billing', 'cafe.passes', 'cafe.cash.shift', 'cafe.cash.read'],
  },
  CAFE_KITCHEN: {
    name: 'Kitchen Staff',
    perms: ['cafe.read', 'cafe.inventory.consume'],
  },
};

async function ensureCafeIndustry() {
  await prisma.industry.upsert({
    where: { code: 'CAFE_OFFICE' },
    update: {
      name: 'Cafe & Office Canteen',
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      code: 'CAFE_OFFICE',
      name: 'Cafe & Office Canteen',
      description:
        'Small cafe, office canteen — token billing, KOT, meal passes, credit billing, TV display',
      status: EntityStatus.ACTIVE,
    },
  });
  const industry = await prisma.industry.findFirst({
    where: { code: 'CAFE_OFFICE', deletedAt: null },
  });
  if (!industry) throw new Error('CAFE_OFFICE industry missing');
  for (const moduleCode of ['cafe', 'billing', 'inventory', 'partner', 'ai', 'accounting']) {
    await prisma.industryModule.upsert({
      where: {
        industryId_moduleCode: { industryId: industry.id, moduleCode },
      },
      update: { isEnabled: true, deletedAt: null },
      create: { industryId: industry.id, moduleCode, isEnabled: true },
    });
  }
  return industry;
}

async function ensurePermissions() {
  const defs: Array<{ code: string; name: string; module: string }> = [
    { code: 'cafe.read', name: 'View cafe', module: 'cafe' },
    { code: 'cafe.manage', name: 'Manage cafe menu & settings', module: 'cafe' },
    { code: 'cafe.billing', name: 'Cafe billing & tokens', module: 'cafe' },
    { code: 'cafe.passes', name: 'Meal passes', module: 'cafe' },
    { code: 'cafe.inventory', name: 'Cafe inventory', module: 'cafe' },
    { code: 'cafe.inventory.consume', name: 'Log kitchen raw consumption', module: 'cafe' },
    { code: 'cafe.staff', name: 'Cafe staff', module: 'cafe' },
    { code: 'cafe.cash.read', name: 'View cafe cash', module: 'cafe' },
    { code: 'cafe.cash.shift', name: 'Open/close counter shift', module: 'cafe' },
    { code: 'cafe.cash.manage', name: 'Manage cafe cash', module: 'cafe' },
    { code: 'cafe.cash.approve', name: 'Approve cafe settlements', module: 'cafe' },
    { code: 'cafe.expense.read', name: 'View cafe expenses', module: 'cafe' },
    { code: 'cafe.expense.manage', name: 'Manage cafe expenses', module: 'cafe' },
    { code: 'cafe.expense.approve', name: 'Approve cafe expenses', module: 'cafe' },
    { code: 'cafe.purchase.read', name: 'View cafe purchases', module: 'cafe' },
    { code: 'cafe.purchase.create', name: 'Create cafe PO', module: 'cafe' },
    { code: 'cafe.purchase.approve', name: 'Approve cafe PO', module: 'cafe' },
    { code: 'cafe.purchase.receive', name: 'Receive cafe GRN', module: 'cafe' },
    { code: 'tenant.read', name: 'Read Tenant', module: 'tenant' },
    { code: 'tenant.update', name: 'Update Tenant', module: 'tenant' },
    { code: 'identity.user.create', name: 'Create User', module: 'identity' },
    { code: 'identity.user.read', name: 'Read User', module: 'identity' },
    { code: 'accounting.gstr1.read', name: 'GSTR-1 read', module: 'accounting' },
    { code: 'accounting.ca.manage', name: 'CA books', module: 'accounting' },
  ];
  for (const p of defs) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { name: p.name, module: p.module },
      create: p,
    });
  }
}

export async function seedCafeMasterTenant() {
  await ensurePermissions();
  const industry = await ensureCafeIndustry();
  const mpinHash = await bcrypt.hash(MPIN, 12);
  const passwordHash = await bcrypt.hash('ChangeMe@2026', 12);

  const permissionRows = await prisma.permission.findMany({
    where: { code: { in: CAFE_PERMISSION_CODES } },
  });
  const permissionByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

  let tenant = await prisma.tenant.findFirst({
    where: { email: TENANT_EMAIL, deletedAt: null },
  });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        industryId: industry.id,
        businessName: BUSINESS_NAME,
        mobile: TENANT_MOBILE,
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
        mobile: TENANT_MOBILE,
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

  const roleIdByCode = new Map<string, string>();
  roleIdByCode.set('TENANT_ADMIN', adminRole.id);
  for (const [code, def] of Object.entries(CAFE_ROLE_DEFS)) {
    let role = await prisma.role.findFirst({
      where: { tenantId: tenant.id, code, deletedAt: null },
    });
    if (!role) {
      role = await prisma.role.create({
        data: { tenantId: tenant.id, code, name: def.name, isSystem: true },
      });
    }
    roleIdByCode.set(code, role.id);
    for (const permCode of def.perms) {
      const pid = permissionByCode.get(permCode);
      if (!pid) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: pid } },
        update: {},
        create: { roleId: role.id, permissionId: pid },
      });
    }
  }

  await prisma.cafeSettings.upsert({
    where: { tenantId: tenant.id },
    update: {
      cafeName: BUSINESS_NAME,
      slug: 'master-cafe',
      phone: TENANT_MOBILE,
      email: TENANT_EMAIL,
      billingMode: 'TOKEN',
      autoKotOnOrder: true,
      tokenResetDaily: true,
      openTime: '07:00',
      closeTime: '22:00',
    },
    create: {
      tenantId: tenant.id,
      cafeName: BUSINESS_NAME,
      slug: 'master-cafe',
      phone: TENANT_MOBILE,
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
    const defaults = [
      { name: 'Breakfast', slug: 'breakfast', mealSlot: 'BREAKFAST', sortOrder: 1 },
      { name: 'Lunch', slug: 'lunch', mealSlot: 'LUNCH', sortOrder: 2 },
      { name: 'Snacks', slug: 'snacks', mealSlot: 'SNACK', sortOrder: 3 },
      { name: 'Beverages', slug: 'beverages', mealSlot: 'ANY', sortOrder: 4 },
    ];
    for (const c of defaults) {
      await prisma.cafeMenuCategory.create({
        data: { tenantId: tenant.id, ...c, isActive: true },
      });
    }
    console.log('✅ Default menu categories seeded (Breakfast, Lunch, Snacks, Beverages)');
  }

  for (const s of STAFF) {
    const existing = await prisma.user.findUnique({ where: { mobile: s.mobile } });
    if (existing?.tenantId && existing.tenantId !== tenant.id) {
      console.warn(
        `⚠️ Re-homing ${s.mobile} from tenant ${existing.tenantId} → Master Cafe (requested production setup)`,
      );
    }
    const user = await prisma.user.upsert({
      where: { mobile: s.mobile },
      update: {
        mpinHash,
        tenantId: tenant.id,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        firstName: s.firstName,
        lastName: s.lastName,
        email: s.email,
        mpinMustChange: false,
      },
      create: {
        mobile: s.mobile,
        email: s.email,
        mpinHash,
        passwordHash,
        firstName: s.firstName,
        lastName: s.lastName,
        userType: UserType.TENANT,
        tenantId: tenant.id,
        status: EntityStatus.ACTIVE,
      },
    });
    const roleId = roleIdByCode.get(s.roleCode);
    if (roleId) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        update: {},
        create: { userId: user.id, roleId },
      });
    }
  }

  console.log('✅ Master Cafe tenant ready');
  console.log(`   Tenant: ${BUSINESS_NAME} (${tenant.id})`);
  console.log(`   MPIN for all staff: ${MPIN}`);
  for (const s of STAFF) {
    console.log(`   ${s.roleCode}: ${s.mobile}`);
  }
}

seedCafeMasterTenant()
  .catch((e) => {
    console.error('❌ seed-cafe-master failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
