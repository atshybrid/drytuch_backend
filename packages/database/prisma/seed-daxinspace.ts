/**
 * Seed DaxinSpace workspace tenant (WORKSPACE_RENT) for daxinspace.com
 * Run: pnpm db:seed-daxinspace
 */
import {
  PrismaClient,
  UserType,
  EntityStatus,
  SubscriptionStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const DS = {
  industryCode: 'WORKSPACE_RENT',
  businessName: 'DaxinSpace',
  email: 'admin@daxinspace.com',
  tenantMobile: '7997991040',
  mobile: '7997991040',
  mpin: '1040',
  slug: 'daxinspace',
  customDomain: 'daxinspace.com',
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
    where: { code: DS.industryCode, deletedAt: null },
  });
  if (!industry) {
    industry = await prisma.industry.create({
      data: {
        name: 'Office & Workspace Lease',
        code: DS.industryCode,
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

async function main() {
  const industry = await ensureIndustry();

  const passwordHash = await bcrypt.hash('Demo@123', 12);
  const mpinHash = await bcrypt.hash(DS.mpin, 12);

  const permissionRows = await prisma.permission.findMany({
    where: { code: { in: PERMS.map((p) => p.code) } },
  });
  const permissionByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

  // Migrate legacy HouseFirst row if present
  const legacy = await prisma.workspaceSettings.findFirst({
    where: { OR: [{ slug: 'housefirst' }, { customDomain: 'housefirst.in' }] },
  });
  if (legacy) {
    await prisma.workspaceSettings.update({
      where: { id: legacy.id },
      data: { slug: DS.slug, customDomain: DS.customDomain, propertyName: DS.businessName },
    });
  }

  let tenant = await prisma.tenant.findFirst({
    where: {
      OR: [{ email: DS.email }, { email: 'demo.workspace@gumasta.demo' }],
      deletedAt: null,
    },
  });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        industryId: industry.id,
        businessName: DS.businessName,
        mobile: DS.tenantMobile,
        email: DS.email,
        gstin: '36AABCD1234A1Z5',
        status: EntityStatus.ACTIVE,
      },
    });
  } else {
    tenant = await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        industryId: industry.id,
        businessName: DS.businessName,
        mobile: DS.tenantMobile,
        email: DS.email,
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
        description: 'Administrator for DaxinSpace',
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
    where: { email: DS.email },
    update: {
      tenantId: tenant.id,
      mobile: DS.mobile,
      mpinHash,
      passwordHash,
      firstName: 'Daxin',
      lastName: 'Admin',
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: DS.email,
      mobile: DS.mobile,
      mpinHash,
      passwordHash,
      firstName: 'Daxin',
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
      propertyName: DS.businessName,
      slug: DS.slug,
      customDomain: DS.customDomain,
      tagline: 'Grade-A coworking & private offices in Gachibowli, Hyderabad',
      description:
        'DaxinSpace is a Hyderabad coworking and commercial office lease space in Gachibowli — private cabins, dedicated desks, meeting rooms and full-floor lease. Transparent SFT rent, CAM, power metering and GST invoices. Not affiliated with Daxin Vistas Gurugram.',
      phone: DS.mobile,
      email: DS.email,
      address: 'Gachibowli, Financial District',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500032',
      gstin: '36AABCD1234A1Z5',
      primaryColor: '#072962',
      accentColor: '#D4AF37',
    },
    create: {
      tenantId: tenant.id,
      propertyName: DS.businessName,
      slug: DS.slug,
      customDomain: DS.customDomain,
      tagline: 'Grade-A coworking & private offices in Gachibowli, Hyderabad',
      description:
        'DaxinSpace is a Hyderabad coworking and commercial office lease space in Gachibowli — private cabins, dedicated desks, meeting rooms and full-floor lease. Transparent SFT rent, CAM, power metering and GST invoices. Not affiliated with Daxin Vistas Gurugram.',
      phone: DS.mobile,
      email: DS.email,
      address: 'Gachibowli, Financial District',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500032',
      gstin: '36AABCD1234A1Z5',
      primaryColor: '#072962',
      accentColor: '#D4AF37',
    },
  });

  // No demo units — add buildings/offices from admin UI
  console.log(`✅ DaxinSpace: https://${DS.customDomain} · login ${DS.mobile} / MPIN ${DS.mpin}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
