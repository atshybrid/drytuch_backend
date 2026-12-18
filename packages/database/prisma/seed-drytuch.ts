/**
 * Seed only Drytuch ecommerce demo tenant (when full seed fails).
 * Run: pnpm db:seed-drytuch
 */
import { PrismaClient, UserType, EntityStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const DRYTUCH = {
  industryCode: 'ECOMMERCE',
  businessName: 'Drytuch',
  email: 'demo.drytuch@gumasta.demo',
  /** Tenant phone (storefront resolve / DRYTUCH_TENANT_MOBILE) */
  tenantMobile: '9100100005',
  /** Store admin login */
  mobile: '8282868389',
  mpin: '1947',
  firstName: 'Drytuch',
  lastName: 'Admin',
};

const TENANT_ADMIN_PERMISSION_CODES = [
  'partner.create',
  'partner.read',
  'partner.update',
  'partner.delete',
  'partner.export',
  'partner.import',
  'partner.credit-control',
  'partner.route-assign',
  'sales.invoice.create',
  'sales.invoice.read',
  'sales.invoice.update',
  'sales.invoice.delete',
  'purchase.order.create',
  'purchase.order.read',
  'inventory.stock.read',
  'inventory.stock.adjust',
  'inventory.opening-stock.create',
  'master.brand.read',
  'master.category.read',
  'master.uom.read',
  'master.gst.read',
  'master.hsn.read',
  'ai.ocr.use',
  'ai.voice.use',
  'ai.assistant.use',
  'tenant.read',
  'tenant.update',
  'catalog.global-product.read',
  'catalog.global-product.search',
  'catalog.tenant-product.create',
  'catalog.tenant-product.read',
  'catalog.tenant-product.update',
  'catalog.tenant-product.delete',
  'catalog.tenant-product.import',
];

async function main() {
  const industry = await prisma.industry.findFirst({
    where: { code: DRYTUCH.industryCode, deletedAt: null },
  });
  if (!industry) {
    throw new Error(`Industry ${DRYTUCH.industryCode} not found — run pnpm db:seed first`);
  }

  const passwordHash = await bcrypt.hash('Demo@123', 12);
  const mpinHash = await bcrypt.hash(DRYTUCH.mpin, 12);

  const existingTenant = await prisma.tenant.findFirst({
    where: { email: DRYTUCH.email, deletedAt: null },
  });

  const tenant = existingTenant
    ? await prisma.tenant.update({
        where: { id: existingTenant.id },
        data: {
          businessName: DRYTUCH.businessName,
          mobile: DRYTUCH.tenantMobile,
          industryId: industry.id,
          status: EntityStatus.ACTIVE,
        },
      })
    : await prisma.tenant.create({
        data: {
          industryId: industry.id,
          businessName: DRYTUCH.businessName,
          mobile: DRYTUCH.tenantMobile,
          email: DRYTUCH.email,
          status: EntityStatus.ACTIVE,
        },
      });

  let role = await prisma.role.findFirst({
    where: { tenantId: tenant.id, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Tenant Admin',
        code: 'TENANT_ADMIN',
        description: `Administrator for ${DRYTUCH.businessName}`,
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const permissions = await prisma.permission.findMany({
    where: { code: { in: TENANT_ADMIN_PERMISSION_CODES } },
  });
  for (const perm of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
      update: {},
      create: { roleId: role.id, permissionId: perm.id },
    });
  }

  // Free login mobile if held by another user (e.g. SuperAdmin) — DryTuch admin takes it
  await prisma.user.updateMany({
    where: { mobile: DRYTUCH.mobile, email: { not: DRYTUCH.email }, deletedAt: null },
    data: { mobile: null },
  });

  const user = await prisma.user.upsert({
    where: { email: DRYTUCH.email },
    update: {
      mobile: DRYTUCH.mobile,
      mpinHash,
      passwordHash,
      firstName: DRYTUCH.firstName,
      lastName: DRYTUCH.lastName,
      tenantId: tenant.id,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: DRYTUCH.email,
      mobile: DRYTUCH.mobile,
      mpinHash,
      passwordHash,
      firstName: DRYTUCH.firstName,
      lastName: DRYTUCH.lastName,
      tenantId: tenant.id,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  let bu = await prisma.businessUnit.findFirst({
    where: { tenantId: tenant.id, code: 'MAIN', deletedAt: null },
  });
  if (!bu) {
    bu = await prisma.businessUnit.create({
      data: {
        tenantId: tenant.id,
        name: 'Main Business Unit',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  let branch = await prisma.branch.findFirst({
    where: { tenantId: tenant.id, code: 'MAIN', deletedAt: null },
  });
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        tenantId: tenant.id,
        businessUnitId: bu.id,
        name: 'Main Branch',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const warehouse = await prisma.warehouse.findFirst({
    where: { tenantId: tenant.id, code: 'MAIN', deletedAt: null },
  });
  if (!warehouse) {
    await prisma.warehouse.create({
      data: {
        tenantId: tenant.id,
        businessUnitId: bu.id,
        branchId: branch.id,
        name: 'Main Warehouse',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  console.log(`✅ Drytuch ready: mobile ${DRYTUCH.mobile} / MPIN ${DRYTUCH.mpin}`);
  console.log(`   Email: ${DRYTUCH.email} / Password: Demo@123`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
