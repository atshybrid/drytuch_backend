/**
 * Seed demo branch manager login for Vedic Hivery / manufacturing tenant.
 * Run: pnpm --filter @gumasta/database db:seed-branch-manager
 *
 * Demo login (dedicated mobile — cafe master can keep 9502337775):
 *   Mobile: 9876543299
 *   MPIN:   3299
 */
import { PrismaClient, UserType, EntityStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { MFG_BRANCH_MANAGER_DEMO } from './demo-mfg-branch-manager';

const prisma = new PrismaClient();

const DEMO = MFG_BRANCH_MANAGER_DEMO;

const ROLE_PERMS = [
  'manufacture.read',
  'manufacture.branch.sales',
  'manufacture.branch.stock_request',
  'manufacture.branch.manage',
  'manufacture.expense.manage',
  'manufacture.hrm.attendance.self',
  'manufacture.hrm.leave.self',
];

const OWNER_MOBILE = '9876543210';

async function resolveManufacturingTenantId() {
  const owner = await prisma.user.findFirst({
    where: { mobile: OWNER_MOBILE, deletedAt: null },
    select: { tenantId: true },
  });
  if (owner?.tenantId) {
    const tenant = await prisma.tenant.findFirst({
      where: { id: owner.tenantId, deletedAt: null },
      include: { industry: { select: { code: true } } },
    });
    if (tenant?.industry?.code === 'MANUFACTURING') return tenant.id;
  }

  const settings = await prisma.manufactureSettings.findFirst({
    select: { tenantId: true },
  });
  if (settings?.tenantId) return settings.tenantId;

  const mfgTenant = await prisma.tenant.findFirst({
    where: { deletedAt: null, industry: { code: 'MANUFACTURING' } },
    select: { id: true },
  });
  if (!mfgTenant) {
    throw new Error(
      'Manufacturing tenant not found — log in as owner 9876543210 first or provision manufacturing.',
    );
  }
  return mfgTenant.id;
}

async function ensureBranchManagerRole(tenantId: string) {
  const permRows = await prisma.permission.findMany({
    where: { code: { in: ROLE_PERMS } },
  });
  const permByCode = new Map(permRows.map((p) => [p.code, p.id]));

  let role = await prisma.role.findFirst({
    where: { tenantId, code: DEMO.roleCode, deletedAt: null },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        tenantId,
        name: 'Branch Manager',
        code: DEMO.roleCode,
        description: 'Retail branch desk — sales, stock, team & settings (no company HQ)',
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  for (const code of ROLE_PERMS) {
    const permissionId = permByCode.get(code);
    if (!permissionId) {
      console.warn(`⚠️  Permission ${code} missing — run branch migrations`);
      continue;
    }
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId } },
      update: {},
      create: { roleId: role.id, permissionId },
    });
  }

  return role;
}

async function main() {
  const tenantId = await resolveManufacturingTenantId();
  const role = await ensureBranchManagerRole(tenantId);

  const mpinHash = await bcrypt.hash(DEMO.mpin, 12);
  const passwordHash = await bcrypt.hash(`Branch@${DEMO.mpin}`, 12);

  const user = await prisma.user.upsert({
    where: { email: DEMO.email },
    update: {
      tenantId,
      mobile: DEMO.mobile,
      mpinHash,
      firstName: DEMO.firstName,
      lastName: DEMO.lastName,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      mpinMustChange: false,
    },
    create: {
      tenantId,
      email: DEMO.email,
      mobile: DEMO.mobile,
      passwordHash,
      mpinHash,
      firstName: DEMO.firstName,
      lastName: DEMO.lastName,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      mpinMustChange: false,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  let employee = await prisma.manufactureEmployee.findFirst({
    where: { tenantId, employeeCode: DEMO.employeeCode },
  });
  if (!employee) {
    employee = await prisma.manufactureEmployee.create({
      data: {
        tenantId,
        employeeCode: DEMO.employeeCode,
        fullName: `${DEMO.firstName} ${DEMO.lastName}`,
        mobile: DEMO.mobile,
        email: DEMO.email,
        designation: 'Branch Manager',
        roleCode: DEMO.roleCode,
        userId: user.id,
        isActive: true,
        joinedAt: new Date(),
      },
    });
  } else {
    employee = await prisma.manufactureEmployee.update({
      where: { id: employee.id },
      data: {
        userId: user.id,
        mobile: DEMO.mobile,
        roleCode: DEMO.roleCode,
        isActive: true,
      },
    });
  }

  const settings = await prisma.manufactureSettings.findUnique({ where: { tenantId } });
  if (settings) {
    const cfg =
      settings.branchConfig && typeof settings.branchConfig === 'object'
        ? (settings.branchConfig as Record<string, unknown>)
        : {};
    await prisma.manufactureSettings.update({
      where: { tenantId },
      data: {
        branchConfig: { ...cfg, enabled: true, subIndustry: cfg.subIndustry ?? 'honey' },
      },
    });
  }

  const retailBranch =
    (await prisma.manufactureRetailBranch.findFirst({
      where: { tenantId, status: 'ACTIVE', code: DEMO.retailBranchCode },
    })) ??
    (await prisma.manufactureRetailBranch.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    }));

  if (retailBranch) {
    await prisma.manufactureRetailBranchStaff.deleteMany({
      where: {
        tenantId,
        employeeId: employee.id,
        retailBranchId: { not: retailBranch.id },
      },
    });
    await prisma.manufactureRetailBranchStaff.upsert({
      where: {
        tenantId_retailBranchId_employeeId: {
          tenantId,
          retailBranchId: retailBranch.id,
          employeeId: employee.id,
        },
      },
      update: {
        staffRole: 'MANAGER',
        isPrimary: true,
        approvalStatus: 'ACTIVE',
        approvedAt: new Date(),
        rejectionReason: null,
      },
      create: {
        tenantId,
        retailBranchId: retailBranch.id,
        employeeId: employee.id,
        staffRole: 'MANAGER',
        isPrimary: true,
        approvalStatus: 'ACTIVE',
        approvedAt: new Date(),
      },
    });
    console.log(`✅ Assigned to branch: ${retailBranch.name} (${retailBranch.code})`);
  } else {
    console.warn('⚠️  No active retail branch — create one as owner, then re-run this seed.');
  }

  console.log('');
  console.log('✅ Branch manager demo ready');
  console.log(`   Login:  http://localhost:3100/manufacturing/login`);
  console.log(`   Desk:   http://localhost:3100/branch-manager`);
  console.log(`   Mobile: ${DEMO.mobile}`);
  console.log(`   MPIN:   ${DEMO.mpin}`);
  if (retailBranch) {
    console.log(`   Branch: ${retailBranch.name} (${retailBranch.code})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
