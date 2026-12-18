/**
 * Seed HouseFirst workspace tenant (WORKSPACE_RENT) for housefirst.in
 * Run: pnpm db:seed-housefirst
 */
import {
  PrismaClient,
  UserType,
  EntityStatus,
  SubscriptionStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const HF = {
  industryCode: 'WORKSPACE_RENT',
  businessName: 'HouseFirst',
  email: 'demo.workspace@gumasta.demo',
  tenantMobile: '9100100006',
  mobile: '9876500006',
  mpin: '1947',
  slug: 'housefirst',
  customDomain: 'housefirst.in',
};

const PERMS = [
  { code: 'workspace.read', name: 'Read Workspace Data', module: 'workspace' },
  { code: 'workspace.manage', name: 'Manage Workspace Property', module: 'workspace' },
  { code: 'workspace.billing', name: 'Workspace Rent Billing', module: 'workspace' },
  { code: 'workspace.leases', name: 'Manage Leases & Agreements', module: 'workspace' },
  { code: 'tenant.read', name: 'Read Tenant', module: 'tenant' },
  { code: 'tenant.update', name: 'Update Tenant', module: 'tenant' },
  { code: 'identity.user.create', name: 'Create User', module: 'identity' },
  { code: 'identity.user.read', name: 'Read User', module: 'identity' },
  { code: 'accounting.gstr1.read', name: 'Read GSTR-1', module: 'accounting' },
  { code: 'accounting.gstr1.export', name: 'Export GSTR-1', module: 'accounting' },
  { code: 'accounting.ca.manage', name: 'Manage CA', module: 'accounting' },
  { code: 'master.gst.read', name: 'Read GST', module: 'master' },
  { code: 'master.sac.read', name: 'Read SAC', module: 'master' },
  { code: 'partner.read', name: 'Read Partner', module: 'partner' },
  { code: 'partner.create', name: 'Create Partner', module: 'partner' },
  { code: 'partner.update', name: 'Update Partner', module: 'partner' },
];

async function ensureIndustry() {
  let industry = await prisma.industry.findFirst({
    where: { code: HF.industryCode, deletedAt: null },
  });
  if (!industry) {
    industry = await prisma.industry.create({
      data: {
        name: 'Office & Workspace Lease',
        code: HF.industryCode,
        description:
          'Office spaces, coworking, and commercial lease — SFT rent, CAM, power billing, GST invoices',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  for (const moduleCode of ['workspace', 'leases', 'billing', 'partner', 'ai', 'accounting']) {
    await prisma.industryModule.upsert({
      where: { industryId_moduleCode: { industryId: industry.id, moduleCode } },
      update: { isEnabled: true, deletedAt: null },
      create: { industryId: industry.id, moduleCode, isEnabled: true },
    });
  }

  for (const p of PERMS) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { name: p.name, module: p.module },
      create: { code: p.code, name: p.name, module: p.module },
    });
  }

  return industry;
}

async function seedUnits(tenantId: string) {
  const buildingCount = await prisma.workspaceBuilding.count({
    where: { tenantId, deletedAt: null },
  });
  if (buildingCount > 0) return;

  const building = await prisma.workspaceBuilding.create({
    data: {
      tenantId,
      name: 'Tower A — Business Center',
      address: 'Plot 42, HITEC City',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500081',
      floors: 5,
      sortOrder: 1,
    },
  });

  const unitSeeds = [
    { unitNo: '101', floor: 1, type: 'CABIN' as const, sft: 120, rent: 45, status: 'OCCUPIED' as const },
    { unitNo: '102', floor: 1, type: 'CABIN' as const, sft: 150, rent: 45, status: 'OCCUPIED' as const },
    { unitNo: '103', floor: 1, type: 'DESK' as const, sft: 80, rent: 35, status: 'VACANT' as const },
    { unitNo: '201', floor: 2, type: 'OPEN_SEAT' as const, sft: 200, rent: 30, status: 'OCCUPIED' as const },
    { unitNo: '202', floor: 2, type: 'OPEN_SEAT' as const, sft: 180, rent: 30, status: 'VACANT' as const },
    { unitNo: '301', floor: 3, type: 'MEETING_ROOM' as const, sft: 250, rent: 55, status: 'VACANT' as const },
  ];

  for (let i = 0; i < unitSeeds.length; i++) {
    const u = unitSeeds[i];
    await prisma.workspaceUnit.create({
      data: {
        tenantId,
        buildingId: building.id,
        unitNo: u.unitNo,
        floor: u.floor,
        unitType: u.type,
        areaSft: u.sft,
        status: u.status,
        rentPerSft: u.rent,
        maintenanceMode: 'PER_SFT',
        maintenancePerSft: 5,
        powerBillingMode: 'PER_UNIT',
        powerUnitRate: 12,
        meterNo: `MTR-${u.unitNo}`,
        sortOrder: i + 1,
      },
    });
  }
}

async function main() {
  const industry = await ensureIndustry();

  const passwordHash = await bcrypt.hash('Demo@123', 12);
  const mpinHash = await bcrypt.hash(HF.mpin, 12);

  const permissionRows = await prisma.permission.findMany({
    where: { code: { in: PERMS.map((p) => p.code) } },
  });
  const permissionByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

  let tenant = await prisma.tenant.findFirst({
    where: { email: HF.email, deletedAt: null },
  });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        industryId: industry.id,
        businessName: HF.businessName,
        mobile: HF.tenantMobile,
        email: HF.email,
        gstin: '36AABCA1234A1Z5',
        status: EntityStatus.ACTIVE,
      },
    });
  } else {
    tenant = await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        industryId: industry.id,
        businessName: HF.businessName,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const freePlan = await prisma.plan.findFirst({ where: { code: 'FREE_TEST' } });
  if (freePlan) {
    const sub = await prisma.subscription.findFirst({ where: { tenantId: tenant.id } });
    if (!sub) {
      await prisma.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: freePlan.id,
          status: SubscriptionStatus.TRIAL,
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
      data: {
        tenantId: tenant.id,
        name: 'Workspace Admin',
        code: 'TENANT_ADMIN',
        description: 'Administrator for HouseFirst',
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }
  for (const p of PERMS) {
    const permissionId = permissionByCode.get(p.code);
    if (!permissionId) continue;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId } },
      update: {},
      create: { roleId: adminRole.id, permissionId },
    });
  }

  const adminUser = await prisma.user.upsert({
    where: { email: HF.email },
    update: {
      tenantId: tenant.id,
      mobile: HF.mobile,
      mpinHash,
      passwordHash,
      firstName: 'Workspace',
      lastName: 'Admin',
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: HF.email,
      mobile: HF.mobile,
      mpinHash,
      passwordHash,
      firstName: 'Workspace',
      lastName: 'Admin',
      tenantId: tenant.id,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: adminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: adminRole.id },
  });

  await prisma.workspaceSettings.upsert({
    where: { tenantId: tenant.id },
    update: {
      propertyName: HF.businessName,
      slug: HF.slug,
      customDomain: HF.customDomain,
      tagline: 'Premium office spaces · SFT billing · GST invoices',
      phone: HF.mobile,
      email: HF.email,
      address: 'HITEC City, Madhapur',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500081',
      gstin: '36AABCA1234A1Z5',
      primaryColor: '#1E3A5F',
      accentColor: '#C9A227',
    },
    create: {
      tenantId: tenant.id,
      propertyName: HF.businessName,
      slug: HF.slug,
      customDomain: HF.customDomain,
      tagline: 'Premium office spaces · SFT billing · GST invoices',
      phone: HF.mobile,
      email: HF.email,
      address: 'HITEC City, Madhapur',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500081',
      gstin: '36AABCA1234A1Z5',
      primaryColor: '#1E3A5F',
      accentColor: '#C9A227',
    },
  });

  await seedUnits(tenant.id);

  console.log(`✅ HouseFirst: https://${HF.customDomain} · login ${HF.mobile} / MPIN ${HF.mpin}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
