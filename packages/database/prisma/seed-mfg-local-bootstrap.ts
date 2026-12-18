/**
 * First-time local manufacturing desk — industry + tenant + roles shell.
 * Run once, then: pnpm db:seed-mfg-staging (or make mfg-staging)
 *
 *   pnpm --filter @gumasta/database db:seed-mfg-local-bootstrap
 */
import { EntityStatus, PrismaClient, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { loadRootEnv } from './load-env';

loadRootEnv();

const prisma = new PrismaClient();

const ROLE_CODES = [
  'MFG_OWNER',
  'MFG_PROCUREMENT_MANAGER',
  'MFG_PLANT_MANAGER',
  'MFG_STORE_KEEPER',
  'MFG_WAREHOUSE_SUPERVISOR',
  'MFG_QC_INSPECTOR',
  'MFG_ACCOUNTANT',
  'MFG_FIELD_REP',
  'MFG_SALES_EXEC',
  'MFG_MARKETING_EXEC',
  'MFG_GATE_WATCHMAN',
  'MFG_HR_MANAGER',
  'MFG_BRANCH_MANAGER',
  'MFG_UNIT_TS',
  'MFG_UNIT_KA',
  'MFG_EMPLOYEE',
  'TENANT_ADMIN',
] as const;

async function main() {
  let industry = await prisma.industry.findFirst({
    where: { code: 'MANUFACTURING', deletedAt: null },
  });
  if (!industry) {
    industry = await prisma.industry.create({
      data: {
        code: 'MANUFACTURING',
        name: 'Food Manufacturing',
        description: 'Honey / food processing — plant & trade',
        status: EntityStatus.ACTIVE,
      },
    });
    console.log('✅ Created industry MANUFACTURING');
  }

  for (const moduleCode of ['manufacture', 'inventory', 'catalog', 'sales', 'purchase', 'partner', 'accounting', 'ai']) {
    await prisma.industryModule.upsert({
      where: { industryId_moduleCode: { industryId: industry.id, moduleCode } },
      update: { isEnabled: true, deletedAt: null },
      create: { industryId: industry.id, moduleCode, isEnabled: true },
    });
  }

  let tenant = await prisma.tenant.findFirst({
    where: { deletedAt: null, industryId: industry.id },
  });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        industryId: industry.id,
        businessName: 'Vedic Hivery',
        email: 'owner@vedichivery.demo',
        mobile: '9876543210',
        status: EntityStatus.ACTIVE,
      },
    });
    console.log('✅ Created manufacturing tenant', tenant.id);
  }

  const freePlan = await prisma.plan.findFirst({ where: { code: 'FREE_TEST' } });
  if (freePlan) {
    const sub = await prisma.subscription.findFirst({ where: { tenantId: tenant.id } });
    if (!sub) {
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

  await prisma.manufactureSettings.upsert({
    where: { tenantId: tenant.id },
    create: {
      tenantId: tenant.id,
      businessName: 'Vedic Hivery',
      slug: 'vedic-hivery-local',
      tagline: 'Production desk · local',
      state: 'Andhra Pradesh',
      stateCode: '37',
    },
    update: {
      businessName: 'Vedic Hivery',
      tagline: 'Production desk · local',
    },
  });

  let mfgPerms = await prisma.permission.findMany({
    where: { code: { startsWith: 'manufacture.' } },
  });
  if (!mfgPerms.some((p) => p.code === 'manufacture.read')) {
    console.warn('⚠️  manufacture.read missing — run: bash scripts/mfg-prod-migrate.sh --apply');
  }
  if (mfgPerms.length < 10) {
    const core: Array<[string, string]> = [
      ['manufacture.read', 'Read manufacturing data'],
      ['manufacture.manage', 'Manage manufacturing settings'],
      ['manufacture.po', 'Purchase orders'],
      ['manufacture.grn', 'GRN'],
      ['manufacture.production', 'Production'],
      ['manufacture.ledger', 'Ledger'],
      ['manufacture.reports', 'Reports'],
      ['manufacture.sales.read', 'Sales read'],
      ['manufacture.sales.create', 'Sales create'],
    ];
    for (const [code, name] of core) {
      await prisma.permission.upsert({
        where: { code },
        update: { name, module: 'manufacture' },
        create: { code, name, module: 'manufacture' },
      });
    }
    mfgPerms = await prisma.permission.findMany({
      where: { code: { startsWith: 'manufacture.' } },
    });
  }

  for (const code of ROLE_CODES) {
    const name = code.replace(/_/g, ' ');
    let role = await prisma.role.findFirst({
      where: { tenantId: tenant.id, code, deletedAt: null },
    });
    if (!role) {
      role = await prisma.role.create({
        data: {
          tenantId: tenant.id,
          code,
          name,
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }
    const permIds =
      code === 'MFG_OWNER' || code === 'TENANT_ADMIN'
        ? mfgPerms.map((p) => p.id)
        : mfgPerms.filter((p) => p.code === 'manufacture.read').map((p) => p.id);
    for (const permissionId of permIds) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }

  const ownerRole = await prisma.role.findFirst({
    where: { tenantId: tenant.id, code: 'MFG_OWNER', deletedAt: null },
  });
  if (ownerRole) {
    const mpinHash = await bcrypt.hash('3210', 12);
    const passwordHash = await bcrypt.hash('Staging@3210', 12);
    const user = await prisma.user.upsert({
      where: { email: 'owner@vedichivery.demo' },
      update: {
        tenantId: tenant.id,
        mobile: '9876543210',
        mpinHash,
        firstName: 'Ramesh',
        lastName: 'Owner',
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        mpinMustChange: false,
        deletedAt: null,
      },
      create: {
        tenantId: tenant.id,
        email: 'owner@vedichivery.demo',
        mobile: '9876543210',
        mpinHash,
        passwordHash,
        firstName: 'Ramesh',
        lastName: 'Owner',
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        mpinMustChange: false,
      },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: ownerRole.id } },
      update: {},
      create: { userId: user.id, roleId: ownerRole.id },
    });
    console.log('✅ Owner login: 9876543210 / 3210');
  }

  console.log('\nNext: pnpm --filter @gumasta/database db:seed-mfg-staging');
  console.log('      (or make mfg-staging for full 3-unit org + all role logins)\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
