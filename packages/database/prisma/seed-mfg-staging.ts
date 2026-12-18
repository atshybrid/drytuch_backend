/**
 * Manufacturing local staging — 3 GST units, 2 branches each, warehouses, role logins.
 *
 * Run after reset:
 *   psql "$DATABASE_URL" -f infrastructure/local/mfg-staging-reset.sql
 *   pnpm --filter @gumasta/database db:seed-mfg-staging
 *
 * Or: make mfg-staging
 */
import {
  PrismaClient,
  EntityStatus,
  UserType,
  WarehouseKind,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const STAGING_MARKER = 'STAGING';

const ROLE_LOGINS = [
  {
    code: 'MFG_OWNER',
    mobile: '9876543210',
    mpin: '3210',
    email: 'owner@vedichivery.demo',
    firstName: 'Ramesh',
    lastName: 'Owner',
  },
  {
    code: 'MFG_PROCUREMENT_MANAGER',
    mobile: '9876543211',
    mpin: '3211',
    email: 'procurement@vedichivery.demo',
    firstName: 'Priya',
    lastName: 'Procurement',
  },
  {
    code: 'MFG_PLANT_MANAGER',
    mobile: '9876543212',
    mpin: '3212',
    email: 'plant@vedichivery.demo',
    firstName: 'Vikram',
    lastName: 'Plant',
    branchCode: 'VH-PLANT-1',
  },
  {
    code: 'MFG_STORE_KEEPER',
    mobile: '9876543213',
    mpin: '3213',
    email: 'store@vedichivery.demo',
    firstName: 'Suresh',
    lastName: 'Store',
    branchCode: 'VH-PLANT-1',
  },
  {
    code: 'MFG_WAREHOUSE_SUPERVISOR',
    mobile: '9876543219',
    mpin: '3219',
    email: 'warehouse@vedichivery.demo',
    firstName: 'Arun',
    lastName: 'Warehouse',
  },
  {
    code: 'MFG_QC_INSPECTOR',
    mobile: '9876543214',
    mpin: '3214',
    email: 'qc@vedichivery.demo',
    firstName: 'Lakshmi',
    lastName: 'QC',
  },
  {
    code: 'MFG_ACCOUNTANT',
    mobile: '9876543215',
    mpin: '3215',
    email: 'accounts@vedichivery.demo',
    firstName: 'Anita',
    lastName: 'Accounts',
  },
  {
    code: 'MFG_SALES_EXEC',
    mobile: '9876543216',
    mpin: '3216',
    email: 'sales@vedichivery.demo',
    firstName: 'Kiran',
    lastName: 'Sales',
  },
  {
    code: 'MFG_GATE_WATCHMAN',
    mobile: '9876543217',
    mpin: '3217',
    email: 'gate@vedichivery.demo',
    firstName: 'Raju',
    lastName: 'Gate',
  },
  {
    code: 'MFG_HR_MANAGER',
    mobile: '9876543218',
    mpin: '3218',
    email: 'hr@vedichivery.demo',
    firstName: 'Sunita',
    lastName: 'HR',
  },
  {
    code: 'MFG_BRANCH_MANAGER',
    mobile: '9876543299',
    mpin: '3299',
    email: 'branch.manager@vedichivery.demo',
    firstName: 'Rajesh',
    lastName: 'BranchMgr',
    branchCode: 'TS-GNT',
    retailCode: '190202',
  },
  {
    code: 'MFG_UNIT_TS',
    mobile: '9876543221',
    mpin: '3221',
    email: 'ts.admin@vedichivery.demo',
    firstName: 'Ravi',
    lastName: 'TS Admin',
    branchCode: 'TS-MAIN',
  },
  {
    code: 'MFG_UNIT_KA',
    mobile: '9876543222',
    mpin: '3222',
    email: 'ka.admin@vedichivery.demo',
    firstName: 'Kavya',
    lastName: 'KA Admin',
    branchCode: 'KA-MAIN',
  },
];

type LoginSpec = (typeof ROLE_LOGINS)[number] & {
  branchCode?: string;
  retailCode?: string;
};

const UNIT_SPECS = [
  {
    code: 'VH-HQ',
    name: 'Vedic Hivery HQ (Plant)',
    entity: {
      legalName: `${STAGING_MARKER} Vedic Hivery AP Pvt Ltd`,
      gstin: '37AAAAA0000A1Z5',
      state: 'Andhra Pradesh',
      stateCode: '37',
      city: 'Tirupati',
      isPrimary: true,
    },
    branches: [
      { code: 'VH-PLANT-1', name: 'Tirupati Main Plant', city: 'Tirupati' },
      { code: 'VH-PLANT-2', name: 'Chittoor Plant', city: 'Chittoor' },
    ],
    warehouses: [
      { code: 'VH-FACTORY-1', name: 'Tirupati Factory Godown', kind: WarehouseKind.FACTORY, branchCode: 'VH-PLANT-1' },
      { code: 'VH-FACTORY-2', name: 'Chittoor Factory Godown', kind: WarehouseKind.FACTORY, branchCode: 'VH-PLANT-2' },
    ],
    retail: [] as Array<{ code: string; name: string; branchCode: string; whCode: string }>,
  },
  {
    code: 'COF-TS',
    name: 'CoFoods Telangana Trading',
    entity: {
      legalName: `${STAGING_MARKER} CoFoods TS Trading LLP`,
      gstin: '36BBBBB0000B1Z5',
      state: 'Telangana',
      stateCode: '36',
      city: 'Hyderabad',
      isPrimary: false,
    },
    branches: [
      { code: 'TS-MAIN', name: 'TS Head Office', city: 'Hyderabad' },
      { code: 'TS-GNT', name: 'Guntur Branch', city: 'Guntur' },
    ],
    warehouses: [
      { code: 'TS-DEPOT', name: 'TS Central Depot', kind: WarehouseKind.DEPOT, branchCode: 'TS-MAIN' },
      { code: 'TS-GNT-STORE', name: 'Guntur Branch Store', kind: WarehouseKind.BRANCH_STORE, branchCode: 'TS-GNT' },
    ],
    retail: [{ code: '190202', name: 'pride', branchCode: 'TS-GNT', whCode: 'TS-GNT-STORE' }],
  },
  {
    code: 'COF-KA',
    name: 'CoFoods Karnataka Trading',
    entity: {
      legalName: `${STAGING_MARKER} CoFoods KA Trading LLP`,
      gstin: '29CCCCC0000C1Z5',
      state: 'Karnataka',
      stateCode: '29',
      city: 'Bengaluru',
      isPrimary: false,
    },
    branches: [
      { code: 'KA-MAIN', name: 'KA Head Office', city: 'Bengaluru' },
      { code: 'KA-MYS', name: 'Mysuru Branch', city: 'Mysuru' },
    ],
    warehouses: [
      { code: 'KA-DEPOT', name: 'KA Central Depot', kind: WarehouseKind.DEPOT, branchCode: 'KA-MAIN' },
      { code: 'KA-MYS-STORE', name: 'Mysuru Branch Store', kind: WarehouseKind.BRANCH_STORE, branchCode: 'KA-MYS' },
    ],
    retail: [{ code: '190203', name: 'mysuru-mart', branchCode: 'KA-MYS', whCode: 'KA-MYS-STORE' }],
  },
];

const UNIT_ADMIN_PERMS = [
  'manufacture.read',
  'manufacture.ledger',
  'manufacture.sales.read',
  'manufacture.sales.create',
  'manufacture.sales.collect',
  'manufacture.expense.read',
  'manufacture.expense.manage',
  'manufacture.warehouse.read',
  'manufacture.reports',
];

const BRANCH_MANAGER_PERMS = [
  'manufacture.read',
  'manufacture.branch.sales',
  'manufacture.branch.stock_request',
  'manufacture.branch.manage',
  'manufacture.expense.manage',
  'manufacture.hrm.read',
  'manufacture.hrm.attendance.self',
  'manufacture.hrm.leave.self',
];

async function resolveManufacturingTenantId() {
  const tenant = await prisma.tenant.findFirst({
    where: { deletedAt: null, industry: { code: 'MANUFACTURING' } },
    select: { id: true, businessName: true },
  });
  if (!tenant) {
    throw new Error('MANUFACTURING tenant not found — run pnpm db:seed first');
  }
  return tenant;
}

async function ensureBranchManagerRolePerms(tenantId: string) {
  const permRows = await prisma.permission.findMany({
    where: { code: { in: BRANCH_MANAGER_PERMS } },
  });
  const role = await prisma.role.findFirst({
    where: { tenantId, code: 'MFG_BRANCH_MANAGER', deletedAt: null },
  });
  if (!role) {
    console.warn('⚠️  MFG_BRANCH_MANAGER role missing — run bootstrap migrations');
    return;
  }
  for (const p of permRows) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } },
      update: {},
      create: { roleId: role.id, permissionId: p.id },
    });
  }
}

async function ensureUnitAdminRoles(tenantId: string) {
  const permRows = await prisma.permission.findMany({
    where: { code: { in: UNIT_ADMIN_PERMS } },
  });
  const permByCode = new Map(permRows.map((p) => [p.code, p.id]));

  for (const code of ['MFG_UNIT_TS', 'MFG_UNIT_KA']) {
    let role = await prisma.role.findFirst({
      where: { tenantId, code, deletedAt: null },
    });
    if (!role) {
      role = await prisma.role.create({
        data: {
          tenantId,
          code,
          name: code === 'MFG_UNIT_TS' ? 'TS Unit Admin' : 'KA Unit Admin',
          description: 'Child company admin — scoped to one GST legal entity via branch',
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }
    for (const perm of UNIT_ADMIN_PERMS) {
      const permissionId = permByCode.get(perm);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }
}

async function upsertLoginUsers(
  tenantId: string,
  branchCodeToId: Map<string, string>,
  retailCodeToId: Map<string, string>,
) {
  for (const spec of ROLE_LOGINS as LoginSpec[]) {
    const role = await prisma.role.findFirst({
      where: { tenantId, code: spec.code, deletedAt: null },
    });
    if (!role) {
      console.warn(`⚠️  Role ${spec.code} missing — skipping ${spec.mobile}`);
      continue;
    }

    const mpinHash = await bcrypt.hash(spec.mpin, 12);
    const passwordHash = await bcrypt.hash(`Staging@${spec.mpin}`, 12);
    const branchId = spec.branchCode ? branchCodeToId.get(spec.branchCode) : undefined;

    await prisma.user.updateMany({
      where: { mobile: spec.mobile, email: { not: spec.email }, deletedAt: null },
      data: { mobile: null },
    });

    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        tenantId,
        mobile: spec.mobile,
        mpinHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        branchId: branchId ?? null,
        mpinMustChange: false,
      },
      create: {
        tenantId,
        email: spec.email,
        mobile: spec.mobile,
        passwordHash,
        mpinHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        branchId: branchId ?? null,
        mpinMustChange: false,
      },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });

    if (spec.code === 'MFG_BRANCH_MANAGER' && spec.retailCode) {
      const retailId = retailCodeToId.get(spec.retailCode);
      if (retailId) {
        let employee = await prisma.manufactureEmployee.findFirst({
          where: { tenantId, mobile: spec.mobile },
        });
        if (!employee) {
          employee = await prisma.manufactureEmployee.create({
            data: {
              tenantId,
              employeeCode: 'BR-MGR-001',
              fullName: `${spec.firstName} ${spec.lastName}`,
              mobile: spec.mobile,
              email: spec.email,
              designation: 'Branch Manager',
              roleCode: spec.code,
              userId: user.id,
              isActive: true,
              joinedAt: new Date(),
            },
          });
        } else {
          employee = await prisma.manufactureEmployee.update({
            where: { id: employee.id },
            data: { userId: user.id, roleCode: spec.code, isActive: true },
          });
        }
        await prisma.manufactureRetailBranchStaff.upsert({
          where: {
            tenantId_retailBranchId_employeeId: {
              tenantId,
              retailBranchId: retailId,
              employeeId: employee.id,
            },
          },
          update: {
            staffRole: 'MANAGER',
            isPrimary: true,
            approvalStatus: 'ACTIVE',
            approvedAt: new Date(),
          },
          create: {
            tenantId,
            retailBranchId: retailId,
            employeeId: employee.id,
            staffRole: 'MANAGER',
            isPrimary: true,
            approvalStatus: 'ACTIVE',
            approvedAt: new Date(),
          },
        });
      }
    }

    console.log(`✅ Login ${spec.code}: ${spec.mobile} / ${spec.mpin}`);
  }
}

async function seedOrgStructure(tenantId: string, ownerUserId?: string) {
  const branchCodeToId = new Map<string, string>();
  const retailCodeToId = new Map<string, string>();
  let primaryEntityId: string | null = null;

  for (const spec of UNIT_SPECS) {
    const entity = await prisma.legalEntity.create({
      data: {
        tenantId,
        legalName: spec.entity.legalName,
        gstin: spec.entity.gstin,
        state: spec.entity.state,
        stateCode: spec.entity.stateCode,
        city: spec.entity.city,
        isPrimary: spec.entity.isPrimary,
        status: EntityStatus.ACTIVE,
      },
    });
    if (spec.entity.isPrimary) primaryEntityId = entity.id;

    const bu = await prisma.businessUnit.create({
      data: {
        tenantId,
        name: spec.name,
        code: spec.code,
        status: EntityStatus.ACTIVE,
        createdBy: ownerUserId,
      },
    });

    for (const b of spec.branches) {
      const branch = await prisma.branch.create({
        data: {
          tenantId,
          businessUnitId: bu.id,
          legalEntityId: entity.id,
          name: b.name,
          code: b.code,
          city: b.city,
          state: spec.entity.state,
          stateCode: spec.entity.stateCode,
          status: EntityStatus.ACTIVE,
          createdBy: ownerUserId,
        },
      });
      branchCodeToId.set(b.code, branch.id);
    }

    for (const w of spec.warehouses) {
      const branchId = branchCodeToId.get(w.branchCode);
      if (!branchId) continue;
      await prisma.warehouse.create({
        data: {
          tenantId,
          businessUnitId: bu.id,
          branchId,
          legalEntityId: entity.id,
          name: w.name,
          code: w.code,
          warehouseKind: w.kind,
          gstin: spec.entity.gstin,
          state: spec.entity.state,
          stateCode: spec.entity.stateCode,
          city: spec.entity.city,
          status: EntityStatus.ACTIVE,
          createdBy: ownerUserId,
        },
      });
    }

    for (const r of spec.retail) {
      const branchId = branchCodeToId.get(r.branchCode);
      const wh = await prisma.warehouse.findFirst({
        where: { tenantId, code: r.whCode },
      });
      if (!branchId || !wh) continue;
      const rb = await prisma.manufactureRetailBranch.create({
        data: {
          tenantId,
          branchId,
          warehouseId: wh.id,
          code: r.code,
          name: r.name,
          branchType: 'DIRECT',
          status: 'ACTIVE',
          city: spec.branches.find((b) => b.code === r.branchCode)?.city,
          state: spec.entity.state,
          createdBy: ownerUserId,
        },
      });
      retailCodeToId.set(r.code, rb.id);
    }

    console.log(`✅ Unit ${spec.code}: ${spec.branches.length} branches, ${spec.warehouses.length} godowns`);
  }

  const settings = await prisma.manufactureSettings.findUnique({ where: { tenantId } });
  if (settings && primaryEntityId) {
    const primaryEntity = await prisma.legalEntity.findUnique({ where: { id: primaryEntityId } });
    await prisma.manufactureSettings.update({
      where: { tenantId },
      data: {
        legalEntityId: primaryEntityId,
        legalName: primaryEntity?.legalName ?? settings.legalName,
        gstin: primaryEntity?.gstin ?? settings.gstin,
        state: primaryEntity?.state ?? settings.state,
        stateCode: primaryEntity?.stateCode ?? settings.stateCode,
        city: primaryEntity?.city ?? settings.city,
        branchConfig: {
          ...(typeof settings.branchConfig === 'object' && settings.branchConfig !== null
            ? settings.branchConfig
            : {}),
          enabled: true,
          subIndustry: 'honey',
        },
      },
    });
  }

  return { branchCodeToId, retailCodeToId, primaryEntityId };
}

async function main() {
  const tenant = await resolveManufacturingTenantId();
  console.log(`\n🏭 Staging seed for: ${tenant.businessName} (${tenant.id})\n`);

  const owner = await prisma.user.findFirst({
    where: { tenantId: tenant.id, mobile: '9876543210', deletedAt: null },
  });

  await ensureUnitAdminRoles(tenant.id);
  await ensureBranchManagerRolePerms(tenant.id);
  const { branchCodeToId, retailCodeToId } = await seedOrgStructure(tenant.id, owner?.id);
  await upsertLoginUsers(tenant.id, branchCodeToId, retailCodeToId);

  const stagingEmails = ROLE_LOGINS.map((r) => r.email);
  const removed = await prisma.user.updateMany({
    where: {
      tenantId: tenant.id,
      deletedAt: null,
      email: { notIn: stagingEmails },
    },
    data: {
      deletedAt: new Date(),
      status: EntityStatus.INACTIVE,
      mobile: null,
    },
  });
  if (removed.count > 0) {
    console.log(`\n🧹 Removed ${removed.count} non-staging login(s) — only demo roles kept`);
  }

  console.log('\n══════════════════════════════════════════════');
  console.log('  STAGING READY — clean slate, no products/sales');
  console.log('  Login: http://localhost:3100/manufacturing/login');
  console.log('══════════════════════════════════════════════');
  console.log('\nRole logins (mobile / MPIN):');
  for (const u of ROLE_LOGINS) {
    console.log(`  ${u.code.padEnd(24)} ${u.mobile} / ${u.mpin}`);
  }
  console.log('\nOrg structure:');
  console.log('  VH-HQ  — VH-PLANT-1, VH-PLANT-2 + VH-FACTORY-1/2');
  console.log('  COF-TS — TS-MAIN, TS-GNT + TS-DEPOT, TS-GNT-STORE (pride retail)');
  console.log('  COF-KA — KA-MAIN, KA-MYS + KA-DEPOT, KA-MYS-STORE (mysuru-mart)');
  console.log('\nUnit admins (scoped to one GST company):');
  console.log('  TS: 9876543221 / 3221  |  KA: 9876543222 / 3222');
  console.log('\nNext: add products → stock → transfer → sale → test issues\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
