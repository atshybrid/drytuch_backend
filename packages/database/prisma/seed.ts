import { PrismaClient, PlanTier, UserType, EntityStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const PERMISSIONS = [
  // Identity
  { code: 'identity.user.create', name: 'Create User', module: 'identity' },
  { code: 'identity.user.read', name: 'Read User', module: 'identity' },
  { code: 'identity.user.update', name: 'Update User', module: 'identity' },
  { code: 'identity.user.delete', name: 'Delete User', module: 'identity' },
  { code: 'identity.role.create', name: 'Create Role', module: 'identity' },
  { code: 'identity.role.read', name: 'Read Role', module: 'identity' },
  { code: 'identity.role.update', name: 'Update Role', module: 'identity' },
  { code: 'identity.role.delete', name: 'Delete Role', module: 'identity' },
  // Tenant
  { code: 'tenant.create', name: 'Create Tenant', module: 'tenant' },
  { code: 'tenant.read', name: 'Read Tenant', module: 'tenant' },
  { code: 'tenant.update', name: 'Update Tenant', module: 'tenant' },
  { code: 'tenant.delete', name: 'Delete Tenant', module: 'tenant' },
  // Subscription
  { code: 'subscription.plan.read', name: 'Read Plans', module: 'subscription' },
  { code: 'subscription.plan.manage', name: 'Manage Plans', module: 'subscription' },
  { code: 'subscription.read', name: 'Read Subscription', module: 'subscription' },
  { code: 'subscription.manage', name: 'Manage Subscription', module: 'subscription' },
  // Industry
  { code: 'industry.create', name: 'Create Industry', module: 'industry' },
  { code: 'industry.read', name: 'Read Industry', module: 'industry' },
  { code: 'industry.update', name: 'Update Industry', module: 'industry' },
  { code: 'industry.delete', name: 'Delete Industry', module: 'industry' },
  // Master (Phase 2)
  { code: 'master.brand.create', name: 'Create Brand', module: 'master' },
  { code: 'master.brand.read', name: 'Read Brand', module: 'master' },
  { code: 'master.brand.update', name: 'Update Brand', module: 'master' },
  { code: 'master.brand.delete', name: 'Delete Brand', module: 'master' },
  { code: 'master.category.create', name: 'Create Category', module: 'master' },
  { code: 'master.category.read', name: 'Read Category', module: 'master' },
  { code: 'master.category.update', name: 'Update Category', module: 'master' },
  { code: 'master.category.delete', name: 'Delete Category', module: 'master' },
  { code: 'master.uom.create', name: 'Create UOM', module: 'master' },
  { code: 'master.uom.read', name: 'Read UOM', module: 'master' },
  { code: 'master.uom.update', name: 'Update UOM', module: 'master' },
  { code: 'master.uom.delete', name: 'Delete UOM', module: 'master' },
  { code: 'master.gst.create', name: 'Create GST Rate', module: 'master' },
  { code: 'master.gst.read', name: 'Read GST Rate', module: 'master' },
  { code: 'master.gst.update', name: 'Update GST Rate', module: 'master' },
  { code: 'master.gst.delete', name: 'Delete GST Rate', module: 'master' },
  { code: 'master.hsn.create', name: 'Create HSN Code', module: 'master' },
  { code: 'master.hsn.read', name: 'Read HSN Code', module: 'master' },
  { code: 'master.hsn.update', name: 'Update HSN Code', module: 'master' },
  { code: 'master.hsn.delete', name: 'Delete HSN Code', module: 'master' },
  // Catalog (Phase 2)
  { code: 'catalog.global-product.create', name: 'Create Global Product', module: 'catalog' },
  { code: 'catalog.global-product.read', name: 'Read Global Product', module: 'catalog' },
  { code: 'catalog.global-product.update', name: 'Update Global Product', module: 'catalog' },
  { code: 'catalog.global-product.delete', name: 'Delete Global Product', module: 'catalog' },
  { code: 'catalog.global-product.approve', name: 'Approve Global Product', module: 'catalog' },
  { code: 'catalog.global-product.search', name: 'Search Global Product', module: 'catalog' },
  { code: 'catalog.tenant-product.create', name: 'Create Tenant Product', module: 'catalog' },
  { code: 'catalog.tenant-product.read', name: 'Read Tenant Product', module: 'catalog' },
  { code: 'catalog.tenant-product.update', name: 'Update Tenant Product', module: 'catalog' },
  { code: 'catalog.tenant-product.delete', name: 'Delete Tenant Product', module: 'catalog' },
  { code: 'catalog.tenant-product.import', name: 'Import from Global Catalog', module: 'catalog' },
  // Partner (Phase 3)
  { code: 'partner.create', name: 'Create Business Partner', module: 'partner' },
  { code: 'partner.read', name: 'Read Business Partner', module: 'partner' },
  { code: 'partner.update', name: 'Update Business Partner', module: 'partner' },
  { code: 'partner.delete', name: 'Delete Business Partner', module: 'partner' },
  { code: 'partner.export', name: 'Export Business Partners', module: 'partner' },
  { code: 'partner.import', name: 'Import Business Partners', module: 'partner' },
  { code: 'partner.credit-control', name: 'Manage Partner Credit', module: 'partner' },
  { code: 'partner.route-assign', name: 'Assign Partner Routes', module: 'partner' },
  // Sales (Phase 6)
  { code: 'sales.invoice.create', name: 'Create Invoice', module: 'sales' },
  { code: 'sales.invoice.read', name: 'Read Invoice', module: 'sales' },
  { code: 'sales.invoice.update', name: 'Update Invoice', module: 'sales' },
  { code: 'sales.invoice.delete', name: 'Delete Invoice', module: 'sales' },
  // Purchase (Phase 5)
  { code: 'purchase.order.create', name: 'Create Purchase Order', module: 'purchase' },
  { code: 'purchase.order.read', name: 'Read Purchase Order', module: 'purchase' },
  // Inventory (Phase 4)
  { code: 'inventory.stock.read', name: 'Read Stock', module: 'inventory' },
  { code: 'inventory.stock.adjust', name: 'Adjust Stock', module: 'inventory' },
  { code: 'inventory.opening-stock.create', name: 'Create Opening Stock', module: 'inventory' },
  // AI (Phase 9)
  { code: 'ai.ocr.use', name: 'Use Invoice OCR', module: 'ai' },
  { code: 'ai.voice.use', name: 'Use Voice AI', module: 'ai' },
  { code: 'ai.assistant.use', name: 'Use AI Business Assistant', module: 'ai' },
];

const INDUSTRIES = [
  {
    name: 'Distributor',
    code: 'DISTRIBUTOR',
    description: 'Wholesale distributors and stockists',
  },
  {
    name: 'Trader',
    code: 'TRADER',
    description: 'Retail traders and dealers',
  },
  {
    name: 'Agricultural Inputs',
    code: 'AGRICULTURAL_INPUTS',
    description: 'Seeds, pesticides, fertilizers, and crop protection products',
  },
  {
    name: 'Hardware & Sanitary',
    code: 'HARDWARE_SANITARY',
    description: 'Hardware, sanitary, plumbing, and building materials',
  },
  {
    name: 'Ecommerce',
    code: 'ECOMMERCE',
    description: 'Online stores, D2C brands, and marketplace sellers',
  },
];

/** Retired industry codes → new code (tenant migration on seed). */
const RETIRED_INDUSTRY_CODE_MAP: Record<string, string> = {
  DISTRIBUTION: 'DISTRIBUTOR',
  SEEDS: 'AGRICULTURAL_INPUTS',
  PESTICIDES: 'AGRICULTURAL_INPUTS',
  FERTILIZERS: 'AGRICULTURAL_INPUTS',
  HARDWARE: 'HARDWARE_SANITARY',
  ELECTRICAL: 'HARDWARE_SANITARY',
  BOUTIQUE: 'TRADER',
  TEXTILE: 'TRADER',
  PHARMA: 'DISTRIBUTOR',
  FMCG: 'DISTRIBUTOR',
  ONLINE_STORE: 'ECOMMERCE',
  D2C: 'ECOMMERCE',
  MARKETPLACE_SELLER: 'ECOMMERCE',
};

const RETIRED_INDUSTRY_CODES = Object.keys(RETIRED_INDUSTRY_CODE_MAP);

const PLANS = [
  {
    name: 'Starter',
    code: 'STARTER',
    tier: PlanTier.STARTER,
    price: 999,
    features: [
      { feature: 'users_limit', value: '3' },
      { feature: 'branches_limit', value: '1' },
      { feature: 'warehouses_limit', value: '1' },
      { feature: 'ocr_credits', value: '50' },
      { feature: 'ai_credits', value: '100' },
    ],
  },
  {
    name: 'Professional',
    code: 'PROFESSIONAL',
    tier: PlanTier.PROFESSIONAL,
    price: 2999,
    features: [
      { feature: 'users_limit', value: '20' },
      { feature: 'branches_limit', value: '5' },
      { feature: 'warehouses_limit', value: '5' },
      { feature: 'ocr_credits', value: '500' },
      { feature: 'ai_credits', value: '1000' },
    ],
  },
  {
    name: 'Enterprise',
    code: 'ENTERPRISE',
    tier: PlanTier.ENTERPRISE,
    price: 9999,
    features: [
      { feature: 'users_limit', value: 'unlimited' },
      { feature: 'branches_limit', value: 'unlimited' },
      { feature: 'warehouses_limit', value: 'unlimited' },
      { feature: 'ocr_credits', value: 'unlimited' },
      { feature: 'ai_credits', value: 'unlimited' },
    ],
  },
];

async function main() {
  console.log('🌱 Seeding Gumasta AI ERP database...');

  // Permissions
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { name: perm.name, module: perm.module },
      create: perm,
    });
  }
  console.log(`✅ ${PERMISSIONS.length} permissions seeded`);

  // Industries
  for (const industry of INDUSTRIES) {
    await prisma.industry.upsert({
      where: { code: industry.code },
      update: { name: industry.name, description: industry.description, status: EntityStatus.ACTIVE },
      create: { ...industry, status: EntityStatus.ACTIVE },
    });
  }
  await migrateAndRetireIndustries();
  console.log(`✅ ${INDUSTRIES.length} industries seeded`);

  // Plans
  for (const plan of PLANS) {
    const created = await prisma.plan.upsert({
      where: { code: plan.code },
      update: { name: plan.name, tier: plan.tier, price: plan.price },
      create: {
        name: plan.name,
        code: plan.code,
        tier: plan.tier,
        price: plan.price,
        status: EntityStatus.ACTIVE,
      },
    });

    for (const feat of plan.features) {
      await prisma.planFeature.upsert({
        where: { planId_feature: { planId: created.id, feature: feat.feature } },
        update: { value: feat.value },
        create: { planId: created.id, feature: feat.feature, value: feat.value },
      });
    }
  }
  console.log(`✅ ${PLANS.length} plans seeded`);

  // Platform SuperAdmin role
  const allPermissions = await prisma.permission.findMany();
  let superAdminRole = await prisma.role.findFirst({
    where: { code: 'SUPER_ADMIN', tenantId: null },
  });
  if (!superAdminRole) {
    superAdminRole = await prisma.role.create({
      data: {
        name: 'Super Admin',
        code: 'SUPER_ADMIN',
        description: 'Platform super administrator with full access',
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  for (const perm of allPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id },
      },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: perm.id },
    });
  }
  console.log('✅ Super Admin role seeded with all permissions');

  // Super Admin user
  const passwordHash = await bcrypt.hash('SuperAdmin@123', 12);
  const mpinHash = await bcrypt.hash('1947', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@gumasta.com' },
    update: { mobile: '8282868389', mpinHash },
    create: {
      email: 'admin@gumasta.com',
      mobile: '8282868389',
      passwordHash,
      mpinHash,
      firstName: 'Super',
      lastName: 'Admin',
      userType: UserType.PLATFORM,
      status: EntityStatus.ACTIVE,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: superAdmin.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: superAdmin.id, roleId: superAdminRole.id },
  });
  console.log('✅ Super Admin user: admin@gumasta.com / SuperAdmin@123');
  console.log('✅ Super Admin mobile login: 8282868389 / MPIN 1947');

  await seedMasterData();
  await seedIndustrySampleAccounts();
  await seedPartnerData();
  console.log('🎉 Seed completed successfully!');
}

const TENANT_ADMIN_PERMISSION_CODES = [
  ...PERMISSIONS.filter((p) =>
    ['partner', 'sales', 'purchase', 'inventory', 'master', 'ai'].includes(p.module),
  ).map((p) => p.code),
  'tenant.read',
  'tenant.update',
  'catalog.global-product.read',
  'catalog.global-product.search',
  'catalog.tenant-product.create',
  'catalog.tenant-product.read',
  'catalog.tenant-product.update',
  'catalog.tenant-product.delete',
  'catalog.tenant-product.import',
  'inventory.opening-stock.create',
];

const INDUSTRY_SAMPLE_ACCOUNTS = [
  {
    industryCode: 'DISTRIBUTOR',
    businessName: 'Ramesh Agro Agencies',
    email: 'demo@rameshagro.com',
    mobile: '9100100001',
    mpin: '1001',
    firstName: 'Ramesh',
    lastName: 'Kumar',
  },
  {
    industryCode: 'TRADER',
    businessName: 'Sri Lakshmi Traders',
    email: 'demo.trader@gumasta.demo',
    mobile: '9100100002',
    mpin: '1002',
    firstName: 'Lakshmi',
    lastName: 'Devi',
  },
  {
    industryCode: 'AGRICULTURAL_INPUTS',
    businessName: 'Krishna Agri Inputs',
    email: 'demo.agri@gumasta.demo',
    mobile: '9100100003',
    mpin: '1003',
    firstName: 'Krishna',
    lastName: 'Reddy',
  },
  {
    industryCode: 'HARDWARE_SANITARY',
    businessName: 'Venkat Hardware & Sanitary',
    email: 'demo.hardware@gumasta.demo',
    mobile: '9100100004',
    mpin: '1004',
    firstName: 'Venkat',
    lastName: 'Rao',
  },
  {
    industryCode: 'ECOMMERCE',
    businessName: 'Drytuch',
    email: 'demo.drytuch@gumasta.demo',
    mobile: '9100100005',
    mpin: '1005',
    firstName: 'Drytuch',
    lastName: 'Admin',
  },
];

async function migrateAndRetireIndustries() {
  const targetByCode = new Map(
    (
      await prisma.industry.findMany({
        where: { code: { in: INDUSTRIES.map((i) => i.code) } },
      })
    ).map((i) => [i.code, i.id]),
  );

  for (const [oldCode, newCode] of Object.entries(RETIRED_INDUSTRY_CODE_MAP)) {
    const oldIndustry = await prisma.industry.findFirst({ where: { code: oldCode } });
    const newIndustryId = targetByCode.get(newCode);
    if (!oldIndustry || !newIndustryId) continue;

    const updated = await prisma.tenant.updateMany({
      where: { industryId: oldIndustry.id },
      data: { industryId: newIndustryId },
    });
    if (updated.count > 0) {
      console.log(`  ↪ Migrated ${updated.count} tenant(s): ${oldCode} → ${newCode}`);
    }
  }

  const retired = await prisma.industry.updateMany({
    where: { code: { in: RETIRED_INDUSTRY_CODES }, deletedAt: null },
    data: { deletedAt: new Date(), status: EntityStatus.INACTIVE },
  });
  if (retired.count > 0) {
    console.log(`  ↪ Retired ${retired.count} old industry record(s)`);
  }
}

async function seedIndustrySampleAccounts() {
  const passwordHash = await bcrypt.hash('Demo@123', 12);
  const permissionRows = await prisma.permission.findMany({
    where: { code: { in: TENANT_ADMIN_PERMISSION_CODES } },
  });
  const permissionByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

  const retiredDemoEmails = [
    'demo.seeds@gumasta.demo',
    'demo.pesticides@gumasta.demo',
    'demo.fertilizers@gumasta.demo',
    'demo.electrical@gumasta.demo',
    'demo.boutique@gumasta.demo',
    'demo.textile@gumasta.demo',
    'demo.pharma@gumasta.demo',
    'demo.fmcg@gumasta.demo',
    'demo.ecommerce@gumasta.demo',
  ];
  await prisma.user.updateMany({
    where: { email: { in: retiredDemoEmails }, deletedAt: null },
    data: { deletedAt: new Date(), status: EntityStatus.INACTIVE, mobile: null },
  });

  console.log('🏭 Seeding industry sample accounts...');

  const legacyEcommerceTenant = await prisma.tenant.findFirst({
    where: { email: 'demo.ecommerce@gumasta.demo', deletedAt: null },
  });
  if (legacyEcommerceTenant) {
    await prisma.tenant.update({
      where: { id: legacyEcommerceTenant.id },
      data: { businessName: 'Drytuch', email: 'demo.drytuch@gumasta.demo' },
    });
    await prisma.user.updateMany({
      where: { tenantId: legacyEcommerceTenant.id, email: 'demo.ecommerce@gumasta.demo' },
      data: { email: 'demo.drytuch@gumasta.demo', firstName: 'Drytuch', lastName: 'Admin' },
    });
  }

  for (const account of INDUSTRY_SAMPLE_ACCOUNTS) {
    const industry = await prisma.industry.findFirst({
      where: { code: account.industryCode },
    });
    if (!industry) {
      console.warn(`⚠️  Industry ${account.industryCode} not found, skipping`);
      continue;
    }

    const existingTenant = await prisma.tenant.findFirst({
      where: { email: account.email, deletedAt: null },
    });

    const tenant = existingTenant
      ? await prisma.tenant.update({
          where: { id: existingTenant.id },
          data: {
            businessName: account.businessName,
            mobile: account.mobile,
            industryId: industry.id,
            status: EntityStatus.ACTIVE,
          },
        })
      : await prisma.tenant.create({
          data: {
            industryId: industry.id,
            businessName: account.businessName,
            mobile: account.mobile,
            email: account.email,
            gstin: account.industryCode === 'DISTRIBUTOR' ? '37AABCR1234A1Z5' : undefined,
            status: EntityStatus.ACTIVE,
          },
        });

    let tenantAdminRole = await prisma.role.findFirst({
      where: { tenantId: tenant.id, code: 'TENANT_ADMIN', deletedAt: null },
    });

    if (!tenantAdminRole) {
      tenantAdminRole = await prisma.role.create({
        data: {
          tenantId: tenant.id,
          name: 'Tenant Admin',
          code: 'TENANT_ADMIN',
          description: `Administrator for ${account.businessName}`,
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }

    for (const code of TENANT_ADMIN_PERMISSION_CODES) {
      const permissionId = permissionByCode.get(code);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: tenantAdminRole.id, permissionId },
        },
        update: {},
        create: { roleId: tenantAdminRole.id, permissionId },
      });
    }

    const mpinHash = await bcrypt.hash(account.mpin, 12);

    await prisma.user.updateMany({
      where: {
        mobile: account.mobile,
        email: { not: account.email },
        deletedAt: null,
      },
      data: { mobile: null },
    });

    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: {
        mobile: account.mobile,
        mpinHash,
        firstName: account.firstName,
        lastName: account.lastName,
        tenantId: tenant.id,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
      },
      create: {
        email: account.email,
        mobile: account.mobile,
        passwordHash,
        mpinHash,
        firstName: account.firstName,
        lastName: account.lastName,
        tenantId: tenant.id,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
      },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: tenantAdminRole.id } },
      update: {},
      create: { userId: user.id, roleId: tenantAdminRole.id },
    });

    console.log(
      `✅ ${industry.name}: mobile ${account.mobile} / MPIN ${account.mpin} (${account.businessName})`,
    );

    await ensureTenantDefaultHierarchy(tenant.id);
  }
}

async function ensureTenantDefaultHierarchy(tenantId: string) {
  let bu = await prisma.businessUnit.findFirst({
    where: { tenantId, code: 'MAIN', deletedAt: null },
  });
  if (!bu) {
    bu = await prisma.businessUnit.create({
      data: {
        tenantId,
        name: 'Main Business Unit',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  let branch = await prisma.branch.findFirst({
    where: { tenantId, code: 'MAIN', deletedAt: null },
  });
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        tenantId,
        businessUnitId: bu.id,
        name: 'Main Branch',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const warehouse = await prisma.warehouse.findFirst({
    where: { tenantId, code: 'MAIN', deletedAt: null },
  });
  if (!warehouse) {
    await prisma.warehouse.create({
      data: {
        tenantId,
        businessUnitId: bu.id,
        branchId: branch.id,
        name: 'Main Warehouse',
        code: 'MAIN',
        status: EntityStatus.ACTIVE,
      },
    });
  }
}

async function seedMasterData() {
  // GST Rates
  const gstRates = [
    { code: 'GST0', percentage: 0, description: 'GST Exempt / Nil Rated' },
    { code: 'GST5', percentage: 5, description: 'GST 5%' },
    { code: 'GST12', percentage: 12, description: 'GST 12%' },
    { code: 'GST18', percentage: 18, description: 'GST 18%' },
    { code: 'GST28', percentage: 28, description: 'GST 28%' },
  ];
  const gstMap: Record<string, string> = {};
  for (const gst of gstRates) {
    const row = await prisma.gstRate.upsert({
      where: { code: gst.code },
      update: { percentage: gst.percentage, description: gst.description },
      create: { ...gst, isActive: true },
    });
    gstMap[gst.code] = row.id;
  }
  console.log(`✅ ${gstRates.length} GST rates seeded`);

  // UOMs
  const uoms = [
    { code: 'KG', name: 'Kilogram', symbol: 'kg', type: 'WEIGHT' as const },
    { code: 'GM', name: 'Gram', symbol: 'g', type: 'WEIGHT' as const },
    { code: 'LTR', name: 'Litre', symbol: 'L', type: 'VOLUME' as const },
    { code: 'ML', name: 'Millilitre', symbol: 'ml', type: 'VOLUME' as const },
    { code: 'PCS', name: 'Pieces', symbol: 'pcs', type: 'COUNT' as const },
    { code: 'BOX', name: 'Box', symbol: 'box', type: 'COUNT' as const },
    { code: 'BAG', name: 'Bag', symbol: 'bag', type: 'COUNT' as const },
    { code: 'CARTON', name: 'Carton', symbol: 'ctn', type: 'COUNT' as const },
  ];
  const uomMap: Record<string, string> = {};
  for (const uom of uoms) {
    const row = await prisma.unitOfMeasure.upsert({
      where: { code: uom.code },
      update: { name: uom.name, symbol: uom.symbol, type: uom.type },
      create: { ...uom, isActive: true },
    });
    uomMap[uom.code] = row.id;
  }
  console.log(`✅ ${uoms.length} UOMs seeded`);

  // UOM Conversions
  const conversions = [
    { from: 'KG', to: 'GM', factor: 1000 },
    { from: 'LTR', to: 'ML', factor: 1000 },
    { from: 'CARTON', to: 'PCS', factor: 24 },
    { from: 'BOX', to: 'PCS', factor: 12 },
  ];
  for (const conv of conversions) {
    await prisma.uomConversion.upsert({
      where: {
        fromUomId_toUomId: { fromUomId: uomMap[conv.from], toUomId: uomMap[conv.to] },
      },
      update: { factor: conv.factor },
      create: {
        fromUomId: uomMap[conv.from],
        toUomId: uomMap[conv.to],
        factor: conv.factor,
      },
    });
  }
  console.log(`✅ ${conversions.length} UOM conversions seeded`);

  // Brands
  const brands = [
    { code: 'TATA', name: 'Tata', description: 'Tata Consumer Products' },
    { code: 'UPL', name: 'UPL', description: 'UPL Limited - Agrochemicals' },
    { code: 'BAYER', name: 'Bayer', description: 'Bayer CropScience' },
    { code: 'ASIAN_PAINTS', name: 'Asian Paints', description: 'Asian Paints Limited' },
    { code: 'CORTEVA', name: 'Corteva', description: 'Corteva Agriscience' },
    { code: 'FORTUNE', name: 'Fortune', description: 'Adani Wilmar - Fortune Oils' },
    { code: 'PARLE', name: 'Parle', description: 'Parle Products' },
    { code: 'JAQUAR', name: 'Jaquar', description: 'Jaquar & Company' },
    { code: 'FINOLEX', name: 'Finolex', description: 'Finolex Industries - Pipes' },
    { code: 'COROMANDEL', name: 'Coromandel', description: 'Coromandel International - Fertilizers' },
    { code: 'URBAN_STYLE', name: 'Urban Style', description: 'Fashion & apparel (ecommerce)' },
    { code: 'TECHZONE', name: 'TechZone', description: 'Electronics & mobile accessories' },
    { code: 'HOMEBOX', name: 'HomeBox', description: 'Home & kitchen products' },
  ];
  const brandMap: Record<string, string> = {};
  for (const brand of brands) {
    const row = await prisma.brand.upsert({
      where: { code: brand.code },
      update: { name: brand.name, description: brand.description },
      create: { ...brand, isActive: true },
    });
    brandMap[brand.code] = row.id;
  }
  console.log(`✅ ${brands.length} brands seeded`);

  const industries = await prisma.industry.findMany({
    where: {
      code: {
        in: ['DISTRIBUTOR', 'TRADER', 'AGRICULTURAL_INPUTS', 'HARDWARE_SANITARY', 'ECOMMERCE'],
      },
    },
  });
  const industryIdByCode = Object.fromEntries(industries.map((i) => [i.code, i.id]));
  const categoryMap = await seedIndustryCategories(industryIdByCode);
  await seedCategoryAttributeFields(categoryMap);

  // HSN
  const hsnEntries = [
    {
      code: '25010010',
      description: 'Common salt (including iodised salt)',
      gst: 'GST5',
    },
    {
      code: '38089199',
      description: 'Insecticides, fungicides, herbicides',
      gst: 'GST18',
    },
    { code: '10063020', description: 'Semi-milled or wholly milled rice', gst: 'GST5' },
    { code: '07132010', description: 'Dried shelled chickpeas (toor dal)', gst: 'GST5' },
    { code: '09103030', description: 'Turmeric (curcuma)', gst: 'GST5' },
    { code: '15121110', description: 'Sunflower-seed oil crude', gst: 'GST5' },
    { code: '19053100', description: 'Sweet biscuits', gst: 'GST18' },
    { code: '31051000', description: 'Mineral or chemical fertilizers NPK', gst: 'GST5' },
    { code: '12072100', description: 'Cotton seeds', gst: 'GST5' },
    { code: '39172390', description: 'Plastic pipes and fittings (CPVC)', gst: 'GST18' },
    { code: '32091090', description: 'Paints and varnishes based on acrylic', gst: 'GST28' },
    { code: '69101000', description: 'Ceramic sanitary fixtures', gst: 'GST28' },
    { code: '61091000', description: 'T-shirts, singlets and vests of cotton', gst: 'GST5' },
    { code: '85183000', description: 'Headphones and earphones', gst: 'GST18' },
    { code: '69120010', description: 'Ceramic tableware (mugs, cups)', gst: 'GST12' },
  ];
  const hsnMap: Record<string, string> = {};
  for (const hsn of hsnEntries) {
    const row = await prisma.hsnCode.upsert({
      where: { code: hsn.code },
      update: { description: hsn.description, gstRateId: gstMap[hsn.gst] },
      create: {
        code: hsn.code,
        description: hsn.description,
        gstRateId: gstMap[hsn.gst],
        isActive: true,
      },
    });
    hsnMap[hsn.code] = row.id;
  }
  console.log(`✅ ${hsnEntries.length} HSN codes seeded`);

  await seedGlobalProductsByIndustry({ brandMap, categoryMap, hsnMap, gstMap, uomMap });
}

async function seedCategoryAttributeFields(
  categoryMap: Record<string, Record<string, string>>,
) {
  const agri = categoryMap.AGRICULTURAL_INPUTS;
  if (!agri) return;

  type FieldSeed = {
    code: string;
    name: string;
    fieldType: 'TEXT' | 'NUMBER' | 'DECIMAL' | 'DATE' | 'BOOLEAN' | 'SELECT';
    isRequired?: boolean;
    sortOrder: number;
  };

  const definitions: Record<string, FieldSeed[]> = {
    SEEDS: [
      { code: 'germinationPercent', name: 'Germination %', fieldType: 'NUMBER', sortOrder: 1 },
      { code: 'lotNumber', name: 'Lot Number', fieldType: 'TEXT', sortOrder: 2 },
      { code: 'batch', name: 'Batch', fieldType: 'TEXT', sortOrder: 3 },
      { code: 'expiryDate', name: 'Expiry Date', fieldType: 'DATE', isRequired: true, sortOrder: 4 },
    ],
    PESTICIDES: [
      { code: 'technicalName', name: 'Technical Name', fieldType: 'TEXT', isRequired: true, sortOrder: 1 },
      { code: 'chemicalComposition', name: 'Chemical Composition', fieldType: 'TEXT', sortOrder: 2 },
      { code: 'targetCrop', name: 'Target Crop', fieldType: 'TEXT', sortOrder: 3 },
    ],
    FERTILIZERS: [
      { code: 'npkRatio', name: 'NPK Ratio', fieldType: 'TEXT', isRequired: true, sortOrder: 1 },
      { code: 'batchNumber', name: 'Batch Number', fieldType: 'TEXT', sortOrder: 2 },
    ],
  };

  let count = 0;
  for (const [categoryCode, fields] of Object.entries(definitions)) {
    const categoryId = agri[categoryCode];
    if (!categoryId) continue;

    for (const field of fields) {
      await prisma.categoryAttributeField.upsert({
        where: { categoryId_code: { categoryId, code: field.code } },
        update: {
          name: field.name,
          fieldType: field.fieldType,
          isRequired: field.isRequired ?? false,
          sortOrder: field.sortOrder,
          status: EntityStatus.ACTIVE,
        },
        create: {
          categoryId,
          code: field.code,
          name: field.name,
          fieldType: field.fieldType,
          isRequired: field.isRequired ?? false,
          sortOrder: field.sortOrder,
          status: EntityStatus.ACTIVE,
        },
      });
      count++;
    }
  }

  console.log(`✅ ${count} category attribute fields seeded (Agri)`);

  const ecommerce = categoryMap.ECOMMERCE;
  if (!ecommerce) return;

  const ecommerceFieldDefs: Record<string, FieldSeed[]> = {
    MENS_WEAR: [
      { code: 'size', name: 'Size', fieldType: 'TEXT', isRequired: true, sortOrder: 1 },
      { code: 'color', name: 'Color', fieldType: 'TEXT', isRequired: true, sortOrder: 2 },
      { code: 'material', name: 'Material', fieldType: 'TEXT', sortOrder: 3 },
      { code: 'fit', name: 'Fit', fieldType: 'TEXT', sortOrder: 4 },
    ],
    WOMENS_WEAR: [
      { code: 'size', name: 'Size', fieldType: 'TEXT', isRequired: true, sortOrder: 1 },
      { code: 'color', name: 'Color', fieldType: 'TEXT', isRequired: true, sortOrder: 2 },
      { code: 'material', name: 'Material', fieldType: 'TEXT', sortOrder: 3 },
    ],
    FOOTWEAR: [
      { code: 'ukSize', name: 'UK Size', fieldType: 'TEXT', isRequired: true, sortOrder: 1 },
      { code: 'color', name: 'Color', fieldType: 'TEXT', sortOrder: 2 },
    ],
    MOBILE_ACCESSORIES: [
      { code: 'compatibleModel', name: 'Compatible Model', fieldType: 'TEXT', sortOrder: 1 },
      { code: 'warrantyMonths', name: 'Warranty (months)', fieldType: 'NUMBER', sortOrder: 2 },
      { code: 'color', name: 'Color', fieldType: 'TEXT', sortOrder: 3 },
    ],
    SKINCARE: [
      { code: 'shade', name: 'Shade', fieldType: 'TEXT', sortOrder: 1 },
      { code: 'volumeMl', name: 'Volume (ml)', fieldType: 'NUMBER', sortOrder: 2 },
      { code: 'expiryDate', name: 'Expiry Date', fieldType: 'DATE', sortOrder: 3 },
    ],
  };

  for (const [categoryCode, fields] of Object.entries(ecommerceFieldDefs)) {
    const categoryId = ecommerce[categoryCode];
    if (!categoryId) continue;

    for (const field of fields) {
      await prisma.categoryAttributeField.upsert({
        where: { categoryId_code: { categoryId, code: field.code } },
        update: {
          name: field.name,
          fieldType: field.fieldType,
          isRequired: field.isRequired ?? false,
          sortOrder: field.sortOrder,
          status: EntityStatus.ACTIVE,
        },
        create: {
          categoryId,
          code: field.code,
          name: field.name,
          fieldType: field.fieldType,
          isRequired: field.isRequired ?? false,
          sortOrder: field.sortOrder,
          status: EntityStatus.ACTIVE,
        },
      });
      count++;
    }
  }

  console.log(`✅ ${count} category attribute fields seeded (Agri + Ecommerce)`);
}

async function seedIndustryCategories(
  industryIdByCode: Record<string, string>,
): Promise<Record<string, Record<string, string>>> {
  type CatNode = { code: string; name: string; children?: CatNode[] };

  const trees: Record<string, CatNode[]> = {
    DISTRIBUTOR: [
      {
        code: 'FMCG',
        name: 'FMCG',
        children: [
          { code: 'SALT', name: 'Salt' },
          { code: 'EDIBLE_OIL', name: 'Edible Oil' },
          { code: 'BISCUITS', name: 'Biscuits' },
        ],
      },
    ],
    TRADER: [
      {
        code: 'GROCERY',
        name: 'Grocery',
        children: [
          { code: 'RICE', name: 'Rice' },
          { code: 'PULSES', name: 'Pulses' },
          { code: 'SPICES', name: 'Spices' },
        ],
      },
    ],
    AGRICULTURAL_INPUTS: [
      {
        code: 'SEEDS',
        name: 'Seeds',
        children: [
          { code: 'COTTON_SEEDS', name: 'Cotton Seeds' },
          { code: 'PADDY_SEEDS', name: 'Paddy Seeds' },
        ],
      },
      {
        code: 'PESTICIDES',
        name: 'Pesticides',
        children: [
          { code: 'INSECTICIDES', name: 'Insecticides' },
          { code: 'FUNGICIDES', name: 'Fungicides' },
        ],
      },
      {
        code: 'FERTILIZERS',
        name: 'Fertilizers',
        children: [{ code: 'NPK_FERTILIZER', name: 'NPK Fertilizers' }],
      },
    ],
    HARDWARE_SANITARY: [
      {
        code: 'HARDWARE',
        name: 'Hardware',
        children: [
          { code: 'PIPES', name: 'Pipes & Fittings' },
          { code: 'PAINTS', name: 'Paints' },
          { code: 'SANITARY', name: 'Sanitary Ware' },
        ],
      },
    ],
    ECOMMERCE: [
      {
        code: 'FASHION',
        name: 'Fashion',
        children: [
          { code: 'MENS_WEAR', name: "Men's Wear" },
          { code: 'WOMENS_WEAR', name: "Women's Wear" },
          { code: 'FOOTWEAR', name: 'Footwear' },
        ],
      },
      {
        code: 'ELECTRONICS',
        name: 'Electronics',
        children: [
          { code: 'MOBILE_ACCESSORIES', name: 'Mobile Accessories' },
          { code: 'COMPUTER_ACCESSORIES', name: 'Computer Accessories' },
        ],
      },
      {
        code: 'HOME_KITCHEN',
        name: 'Home & Kitchen',
        children: [
          { code: 'HOME_DECOR', name: 'Home Decor' },
          { code: 'KITCHENWARE', name: 'Kitchenware' },
        ],
      },
      {
        code: 'BEAUTY_PERSONAL',
        name: 'Beauty & Personal Care',
        children: [
          { code: 'SKINCARE', name: 'Skincare' },
          { code: 'GROOMING', name: 'Grooming' },
        ],
      },
    ],
  };

  const categoryMap: Record<string, Record<string, string>> = {};
  let total = 0;

  async function upsertNode(
    industryId: string,
    industryCode: string,
    node: CatNode,
    level: number,
    parentId?: string,
  ) {
    const row = await prisma.category.upsert({
      where: { industryId_code: { industryId, code: node.code } },
      update: { name: node.name, level, parentId, isActive: true, deletedAt: null },
      create: {
        industryId,
        code: node.code,
        name: node.name,
        level,
        parentId,
        isActive: true,
      },
    });
    if (!categoryMap[industryCode]) categoryMap[industryCode] = {};
    categoryMap[industryCode][node.code] = row.id;
    total++;

    for (const child of node.children ?? []) {
      await upsertNode(industryId, industryCode, child, level + 1, row.id);
    }
  }

  for (const [industryCode, nodes] of Object.entries(trees)) {
    const industryId = industryIdByCode[industryCode];
    if (!industryId) continue;
    for (const node of nodes) {
      await upsertNode(industryId, industryCode, node, 0);
    }
  }

  console.log(`✅ Industry-wise category trees seeded (${total} categories)`);
  return categoryMap;
}

type GlobalVariantSeed = {
  variantName: string;
  sku: string;
  barcode: string;
  cartonBarcode?: string;
  baseUom: string;
  cartonUom?: string;
  netQuantity: number;
  unitsPerCarton?: number;
};

type GlobalProductSeed = {
  code: string;
  name: string;
  slug: string;
  industryCode: string;
  brandCode: string;
  categoryCode: string;
  hsnCode: string;
  gstCode: string;
  description: string;
  aliases?: string[];
  searchKeywords?: string[];
  variants: GlobalVariantSeed[];
};

async function seedGlobalProductsByIndustry(maps: {
  brandMap: Record<string, string>;
  categoryMap: Record<string, Record<string, string>>;
  hsnMap: Record<string, string>;
  gstMap: Record<string, string>;
  uomMap: Record<string, string>;
}) {
  const industries = await prisma.industry.findMany({
    where: {
      code: {
        in: ['DISTRIBUTOR', 'TRADER', 'AGRICULTURAL_INPUTS', 'HARDWARE_SANITARY', 'ECOMMERCE'],
      },
    },
  });
  const industryMap = Object.fromEntries(industries.map((i) => [i.code, i.id]));

  const products: GlobalProductSeed[] = [
    // ── DISTRIBUTOR (FMCG wholesale) ──
    {
      code: 'TATA-SALT',
      name: 'Tata Salt',
      slug: 'tata-salt',
      industryCode: 'DISTRIBUTOR',
      brandCode: 'TATA',
      categoryCode: 'SALT',
      hsnCode: '25010010',
      gstCode: 'GST5',
      description: 'Tata iodised salt for daily cooking',
      aliases: ['Tata Uppu', 'టాటా ఉప్పు', 'Tata Salt 1kg', 'Salt 1kg'],
      searchKeywords: ['Tata Salt', 'Tata Uppu', 'Salt', 'ఉప్పు', 'iodised salt'],
      variants: [
        { variantName: '500gm', sku: 'TATA-SALT-500G', barcode: '8901030865001', baseUom: 'KG', netQuantity: 0.5 },
        { variantName: '1kg', sku: 'TATA-SALT-1KG', barcode: '8901030865018', baseUom: 'KG', netQuantity: 1 },
        {
          variantName: '1kg Carton (24 pcs)',
          sku: 'TATA-SALT-1KG-CTN',
          barcode: '8901030865025',
          cartonBarcode: '8901030865099',
          baseUom: 'KG',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 24,
        },
        { variantName: '2kg', sku: 'TATA-SALT-2KG', barcode: '8901030865032', baseUom: 'KG', netQuantity: 2 },
      ],
    },
    {
      code: 'FORTUNE-SUNLITE-OIL',
      name: 'Fortune Sunlite Refined Sunflower Oil',
      slug: 'fortune-sunlite-oil',
      industryCode: 'DISTRIBUTOR',
      brandCode: 'FORTUNE',
      categoryCode: 'EDIBLE_OIL',
      hsnCode: '15121110',
      gstCode: 'GST5',
      description: 'Fortune Sunlite refined sunflower cooking oil',
      aliases: ['Fortune Oil', 'Sunflower Oil', 'సూర్యకాంతి నూనె'],
      searchKeywords: ['Fortune', 'Sunlite', 'sunflower oil', 'cooking oil'],
      variants: [
        { variantName: '1 Litre', sku: 'FORTUNE-OIL-1L', barcode: '8901066221001', baseUom: 'LTR', netQuantity: 1 },
        { variantName: '5 Litre', sku: 'FORTUNE-OIL-5L', barcode: '8901066221005', baseUom: 'LTR', netQuantity: 5 },
        {
          variantName: '1L Carton (12 pcs)',
          sku: 'FORTUNE-OIL-1L-CTN',
          barcode: '8901066221012',
          cartonBarcode: '8901066221099',
          baseUom: 'LTR',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 12,
        },
      ],
    },
    {
      code: 'PARLE-G',
      name: 'Parle-G Gold Biscuits',
      slug: 'parle-g-gold',
      industryCode: 'DISTRIBUTOR',
      brandCode: 'PARLE',
      categoryCode: 'BISCUITS',
      hsnCode: '19053100',
      gstCode: 'GST18',
      description: 'Parle-G gold glucose biscuits',
      aliases: ['Parle G', 'ParleG', 'Glucose Biscuit'],
      searchKeywords: ['Parle', 'biscuit', 'glucose'],
      variants: [
        { variantName: '250g', sku: 'PARLE-G-250G', barcode: '8901719125001', baseUom: 'GM', netQuantity: 250 },
        { variantName: '800g', sku: 'PARLE-G-800G', barcode: '8901719128001', baseUom: 'GM', netQuantity: 800 },
        {
          variantName: '250g Box (24 pcs)',
          sku: 'PARLE-G-250G-BOX',
          barcode: '8901719125024',
          cartonBarcode: '8901719125099',
          baseUom: 'GM',
          cartonUom: 'BOX',
          netQuantity: 250,
          unitsPerCarton: 24,
        },
      ],
    },

    // ── TRADER (retail grocery) ──
    {
      code: 'SONA-MASURI-RICE',
      name: 'Sona Masoori Rice',
      slug: 'sona-masoori-rice',
      industryCode: 'TRADER',
      brandCode: 'TATA',
      categoryCode: 'RICE',
      hsnCode: '10063020',
      gstCode: 'GST5',
      description: 'Premium Sona Masoori raw rice for retail',
      aliases: ['Sona Rice', 'సోనా మసూరి బియ్యం', 'Masoori Rice'],
      searchKeywords: ['rice', 'sona masoori', 'biyyam'],
      variants: [
        { variantName: '1kg', sku: 'SONA-RICE-1KG', barcode: '8902001001001', baseUom: 'KG', netQuantity: 1 },
        { variantName: '5kg', sku: 'SONA-RICE-5KG', barcode: '8902001005001', baseUom: 'KG', netQuantity: 5 },
        { variantName: '25kg Bag', sku: 'SONA-RICE-25KG', barcode: '8902001025001', baseUom: 'KG', netQuantity: 25 },
        {
          variantName: '25kg Bag Carton (2 bags)',
          sku: 'SONA-RICE-25KG-CTN',
          barcode: '8902001025002',
          cartonBarcode: '8902001025099',
          baseUom: 'KG',
          cartonUom: 'CARTON',
          netQuantity: 25,
          unitsPerCarton: 2,
        },
      ],
    },
    {
      code: 'TOOR-DAL',
      name: 'Toor Dal (Kandi Pappu)',
      slug: 'toor-dal',
      industryCode: 'TRADER',
      brandCode: 'TATA',
      categoryCode: 'PULSES',
      hsnCode: '07132010',
      gstCode: 'GST5',
      description: 'Premium toor dal / kandi pappu',
      aliases: ['Kandi Pappu', 'కంది పప్పు', 'Arhar Dal'],
      searchKeywords: ['toor dal', 'pulses', 'kandi'],
      variants: [
        { variantName: '500gm', sku: 'TOOR-DAL-500G', barcode: '8902002000501', baseUom: 'KG', netQuantity: 0.5 },
        { variantName: '1kg', sku: 'TOOR-DAL-1KG', barcode: '8902002001001', baseUom: 'KG', netQuantity: 1 },
        { variantName: '5kg', sku: 'TOOR-DAL-5KG', barcode: '8902002005001', baseUom: 'KG', netQuantity: 5 },
      ],
    },
    {
      code: 'TURMERIC-POWDER',
      name: 'Turmeric Powder',
      slug: 'turmeric-powder',
      industryCode: 'TRADER',
      brandCode: 'TATA',
      categoryCode: 'SPICES',
      hsnCode: '09103030',
      gstCode: 'GST5',
      description: 'Pure turmeric powder / pasupu',
      aliases: ['Pasupu', 'పసుపు', 'Haldi Powder'],
      searchKeywords: ['turmeric', 'spice', 'pasupu'],
      variants: [
        { variantName: '100gm', sku: 'TURMERIC-100G', barcode: '8902003000101', baseUom: 'GM', netQuantity: 100 },
        { variantName: '250gm', sku: 'TURMERIC-250G', barcode: '8902003000251', baseUom: 'GM', netQuantity: 250 },
        {
          variantName: '100g Box (50 pcs)',
          sku: 'TURMERIC-100G-BOX',
          barcode: '8902003000150',
          cartonBarcode: '8902003000199',
          baseUom: 'GM',
          cartonUom: 'BOX',
          netQuantity: 100,
          unitsPerCarton: 50,
        },
      ],
    },

    // ── AGRICULTURAL INPUTS ──
    {
      code: 'UPL-MONOCIL',
      name: 'UPL Monocil (Monocrotophos 36% SL)',
      slug: 'upl-monocil',
      industryCode: 'AGRICULTURAL_INPUTS',
      brandCode: 'UPL',
      categoryCode: 'INSECTICIDES',
      hsnCode: '38089199',
      gstCode: 'GST18',
      description: 'Broad spectrum insecticide for cotton, paddy, and vegetables',
      aliases: ['Monocil', 'Monocrotophos', 'మోనోసిల్'],
      searchKeywords: ['insecticide', 'monocil', 'pesticide', 'UPL'],
      variants: [
        { variantName: '250ml', sku: 'UPL-MONO-250ML', barcode: '8903001000251', baseUom: 'ML', netQuantity: 250 },
        { variantName: '500ml', sku: 'UPL-MONO-500ML', barcode: '8903001000501', baseUom: 'ML', netQuantity: 500 },
        { variantName: '1 Litre', sku: 'UPL-MONO-1L', barcode: '8903001001001', baseUom: 'LTR', netQuantity: 1 },
        {
          variantName: '1L Carton (12 bottles)',
          sku: 'UPL-MONO-1L-CTN',
          barcode: '8903001001012',
          cartonBarcode: '8903001001099',
          baseUom: 'LTR',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 12,
        },
      ],
    },
    {
      code: 'BAYER-NATIVO',
      name: 'Bayer Nativo 75 WG',
      slug: 'bayer-nativo',
      industryCode: 'AGRICULTURAL_INPUTS',
      brandCode: 'BAYER',
      categoryCode: 'FUNGICIDES',
      hsnCode: '38089199',
      gstCode: 'GST18',
      description: 'Fungicide for blast and sheath blight in paddy',
      aliases: ['Nativo', 'నాటివో', 'Tebuconazole Trifloxystrobin'],
      searchKeywords: ['fungicide', 'nativo', 'paddy', 'Bayer'],
      variants: [
        { variantName: '100gm', sku: 'BAYER-NAT-100G', barcode: '8903002000101', baseUom: 'GM', netQuantity: 100 },
        { variantName: '250gm', sku: 'BAYER-NAT-250G', barcode: '8903002000251', baseUom: 'GM', netQuantity: 250 },
        {
          variantName: '100g Carton (50 packs)',
          sku: 'BAYER-NAT-100G-CTN',
          barcode: '8903002000150',
          cartonBarcode: '8903002000199',
          baseUom: 'GM',
          cartonUom: 'CARTON',
          netQuantity: 100,
          unitsPerCarton: 50,
        },
      ],
    },
    {
      code: 'CORTEVA-COTTON-SEED',
      name: 'Corteva Cotton Hybrid Seeds',
      slug: 'corteva-cotton-seed',
      industryCode: 'AGRICULTURAL_INPUTS',
      brandCode: 'CORTEVA',
      categoryCode: 'COTTON_SEEDS',
      hsnCode: '12072100',
      gstCode: 'GST5',
      description: 'High-yield Bt cotton hybrid seeds',
      aliases: ['Cotton Seeds', 'పత్తి విత్తనాలు', 'Bt Cotton'],
      searchKeywords: ['cotton', 'seeds', 'corteva', 'hybrid'],
      variants: [
        { variantName: '450gm Pack', sku: 'CORTEVA-CTN-450G', barcode: '8903003000451', baseUom: 'GM', netQuantity: 450 },
        { variantName: '900gm Pack', sku: 'CORTEVA-CTN-900G', barcode: '8903003000901', baseUom: 'GM', netQuantity: 900 },
        {
          variantName: '450g Carton (20 packs)',
          sku: 'CORTEVA-CTN-450G-CTN',
          barcode: '8903003000452',
          cartonBarcode: '8903003000499',
          baseUom: 'GM',
          cartonUom: 'CARTON',
          netQuantity: 450,
          unitsPerCarton: 20,
        },
      ],
    },
    {
      code: 'COROMANDEL-GROMOR',
      name: 'Coromandel Gromor NPK 19:19:19',
      slug: 'coromandel-gromor',
      industryCode: 'AGRICULTURAL_INPUTS',
      brandCode: 'COROMANDEL',
      categoryCode: 'NPK_FERTILIZER',
      hsnCode: '31051000',
      gstCode: 'GST5',
      description: 'Water-soluble NPK fertilizer for foliar and drip',
      aliases: ['Gromor', 'NPK 19-19-19', 'గ్రోమోర్'],
      searchKeywords: ['fertilizer', 'NPK', 'gromor', 'coromandel'],
      variants: [
        { variantName: '1kg', sku: 'GROMOR-1KG', barcode: '8903004001001', baseUom: 'KG', netQuantity: 1 },
        { variantName: '5kg', sku: 'GROMOR-5KG', barcode: '8903004005001', baseUom: 'KG', netQuantity: 5 },
        {
          variantName: '1kg Carton (25 packs)',
          sku: 'GROMOR-1KG-CTN',
          barcode: '8903004001025',
          cartonBarcode: '8903004001099',
          baseUom: 'KG',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 25,
        },
      ],
    },

    // ── HARDWARE & SANITARY ──
    {
      code: 'ASIAN-PAINTS-APEX',
      name: 'Asian Paints Apex Ultima',
      slug: 'asian-paints-apex',
      industryCode: 'HARDWARE_SANITARY',
      brandCode: 'ASIAN_PAINTS',
      categoryCode: 'PAINTS',
      hsnCode: '32091090',
      gstCode: 'GST28',
      description: 'Premium interior emulsion paint',
      aliases: ['Apex Ultima', 'Asian Paint', 'ఏషియన్ పెయింట్'],
      searchKeywords: ['paint', 'emulsion', 'asian paints', 'apex'],
      variants: [
        { variantName: '1 Litre', sku: 'APEX-1L', barcode: '8904001001001', baseUom: 'LTR', netQuantity: 1 },
        { variantName: '4 Litre', sku: 'APEX-4L', barcode: '8904001004001', baseUom: 'LTR', netQuantity: 4 },
        { variantName: '10 Litre', sku: 'APEX-10L', barcode: '8904001010001', baseUom: 'LTR', netQuantity: 10 },
        {
          variantName: '1L Carton (6 tins)',
          sku: 'APEX-1L-CTN',
          barcode: '8904001001006',
          cartonBarcode: '8904001001099',
          baseUom: 'LTR',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 6,
        },
      ],
    },
    {
      code: 'FINOLEX-CPVC-PIPE',
      name: 'Finolex CPVC Pipe 1 inch',
      slug: 'finolex-cpvc-pipe',
      industryCode: 'HARDWARE_SANITARY',
      brandCode: 'FINOLEX',
      categoryCode: 'PIPES',
      hsnCode: '39172390',
      gstCode: 'GST18',
      description: 'CPVC hot and cold water plumbing pipe',
      aliases: ['CPVC Pipe', '1 inch pipe', 'సీపీవీసీ పైపు'],
      searchKeywords: ['cpvc', 'pipe', 'finolex', 'plumbing'],
      variants: [
        { variantName: '3m Length', sku: 'FINOLEX-CPVC-1IN-3M', barcode: '8904002001003', baseUom: 'PCS', netQuantity: 1 },
        { variantName: '6m Length', sku: 'FINOLEX-CPVC-1IN-6M', barcode: '8904002001006', baseUom: 'PCS', netQuantity: 1 },
        {
          variantName: '3m Carton (50 pcs)',
          sku: 'FINOLEX-CPVC-3M-CTN',
          barcode: '8904002001050',
          cartonBarcode: '8904002001099',
          baseUom: 'PCS',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 50,
        },
      ],
    },
    {
      code: 'JAQUAR-WASH-BASIN',
      name: 'Jaquar Wash Basin',
      slug: 'jaquar-wash-basin',
      industryCode: 'HARDWARE_SANITARY',
      brandCode: 'JAQUAR',
      categoryCode: 'SANITARY',
      hsnCode: '69101000',
      gstCode: 'GST28',
      description: 'Ceramic countertop wash basin',
      aliases: ['Wash Basin', 'బాసిన్', 'Jaquar Basin'],
      searchKeywords: ['sanitary', 'basin', 'jaquar', 'ceramic'],
      variants: [
        { variantName: 'Single Piece', sku: 'JAQUAR-BASIN-01', barcode: '8904003000001', baseUom: 'PCS', netQuantity: 1 },
        {
          variantName: 'Single Piece Carton (10 pcs)',
          sku: 'JAQUAR-BASIN-01-CTN',
          barcode: '8904003000010',
          cartonBarcode: '8904003000099',
          baseUom: 'PCS',
          cartonUom: 'CARTON',
          netQuantity: 1,
          unitsPerCarton: 10,
        },
      ],
    },

    // ── ECOMMERCE (online store / D2C) ──
    {
      code: 'MENS-COTTON-TEE',
      name: 'Men Cotton Round Neck T-Shirt',
      slug: 'mens-cotton-tee',
      industryCode: 'ECOMMERCE',
      brandCode: 'URBAN_STYLE',
      categoryCode: 'MENS_WEAR',
      hsnCode: '61091000',
      gstCode: 'GST5',
      description: 'Premium 100% cotton round neck t-shirt for online retail',
      aliases: ['Cotton T-Shirt', 'Round Neck Tee', 'Mens Tee'],
      searchKeywords: ['tshirt', 'cotton tee', 'mens wear', 'fashion'],
      variants: [
        { variantName: 'M / Navy Blue', sku: 'TEE-M-NVY', barcode: '8905001001001', baseUom: 'PCS', netQuantity: 1 },
        { variantName: 'L / Navy Blue', sku: 'TEE-L-NVY', barcode: '8905001001002', baseUom: 'PCS', netQuantity: 1 },
        { variantName: 'M / Black', sku: 'TEE-M-BLK', barcode: '8905001001003', baseUom: 'PCS', netQuantity: 1 },
        { variantName: 'L / Black', sku: 'TEE-L-BLK', barcode: '8905001001004', baseUom: 'PCS', netQuantity: 1 },
      ],
    },
    {
      code: 'WIRELESS-EARBUDS',
      name: 'TechZone Wireless Earbuds Pro',
      slug: 'wireless-earbuds-pro',
      industryCode: 'ECOMMERCE',
      brandCode: 'TECHZONE',
      categoryCode: 'MOBILE_ACCESSORIES',
      hsnCode: '85183000',
      gstCode: 'GST18',
      description: 'Bluetooth 5.3 TWS earbuds with charging case',
      aliases: ['TWS Earbuds', 'Bluetooth Earphones', 'Wireless Earbuds'],
      searchKeywords: ['earbuds', 'bluetooth', 'tws', 'headphones'],
      variants: [
        { variantName: 'White', sku: 'EARBUD-WHT', barcode: '8905002001001', baseUom: 'PCS', netQuantity: 1 },
        { variantName: 'Black', sku: 'EARBUD-BLK', barcode: '8905002001002', baseUom: 'PCS', netQuantity: 1 },
      ],
    },
    {
      code: 'CERAMIC-MUG-SET',
      name: 'HomeBox Ceramic Mug Set (2 pcs)',
      slug: 'ceramic-mug-set',
      industryCode: 'ECOMMERCE',
      brandCode: 'HOMEBOX',
      categoryCode: 'HOME_DECOR',
      hsnCode: '69120010',
      gstCode: 'GST12',
      description: 'Microwave-safe ceramic coffee mug set for home decor',
      aliases: ['Coffee Mug', 'Mug Set', 'Ceramic Cup'],
      searchKeywords: ['mug', 'ceramic', 'home decor', 'kitchen'],
      variants: [
        { variantName: '350ml White', sku: 'MUG-350-WHT', barcode: '8905003001001', baseUom: 'PCS', netQuantity: 1 },
        {
          variantName: '350ml White (Pack of 6)',
          sku: 'MUG-350-WHT-6',
          barcode: '8905003001006',
          cartonBarcode: '8905003001099',
          baseUom: 'PCS',
          cartonUom: 'BOX',
          netQuantity: 1,
          unitsPerCarton: 6,
        },
      ],
    },
  ];

  let created = 0;
  let updated = 0;

  for (const seed of products) {
    const industryId = industryMap[seed.industryCode];
    if (!industryId) {
      console.warn(`⚠️  Industry ${seed.industryCode} not found, skipping ${seed.code}`);
      continue;
    }

    const brandId = maps.brandMap[seed.brandCode];
    const categoryId = maps.categoryMap[seed.industryCode]?.[seed.categoryCode];
    const hsnId = maps.hsnMap[seed.hsnCode];
    const gstRateId = maps.gstMap[seed.gstCode];
    if (!brandId || !categoryId || !gstRateId) {
      console.warn(`⚠️  Missing refs for ${seed.code}, skipping`);
      continue;
    }

    const existing = await prisma.globalProduct.findUnique({ where: { code: seed.code } });
    const product = await prisma.globalProduct.upsert({
      where: { code: seed.code },
      update: {
        name: seed.name,
        industryId,
        brandId,
        categoryId,
        hsnId,
        gstRateId,
        description: seed.description,
        isApproved: true,
        approvalStatus: 'APPROVED',
        isActive: true,
        searchKeywords: seed.searchKeywords ?? [],
      },
      create: {
        code: seed.code,
        name: seed.name,
        slug: seed.slug,
        industryId,
        brandId,
        categoryId,
        hsnId,
        gstRateId,
        description: seed.description,
        isApproved: true,
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        isActive: true,
        searchKeywords: seed.searchKeywords ?? [],
      },
    });

    if (existing) updated++;
    else created++;

    if (seed.aliases?.length) {
      for (const alias of seed.aliases) {
        await prisma.globalProductAlias.upsert({
          where: { globalProductId_alias: { globalProductId: product.id, alias } },
          update: { normalizedAlias: alias.toLowerCase().trim() },
          create: {
            globalProductId: product.id,
            alias,
            normalizedAlias: alias.toLowerCase().trim(),
          },
        });
      }
    }

    for (const v of seed.variants) {
      const baseUomId = maps.uomMap[v.baseUom];
      const cartonUomId = v.cartonUom ? maps.uomMap[v.cartonUom] : undefined;
      if (!baseUomId) continue;

      const existingVariant = await prisma.globalProductVariant.findFirst({
        where: { globalProductId: product.id, sku: v.sku },
      });

      const variantData = {
        variantName: v.variantName,
        barcode: v.barcode,
        cartonBarcode: v.cartonBarcode,
        baseUomId,
        cartonUomId: v.unitsPerCarton ? cartonUomId : undefined,
        netQuantity: v.netQuantity,
        unitsPerCarton: v.unitsPerCarton,
        isActive: true,
      };

      if (existingVariant) {
        await prisma.globalProductVariant.update({
          where: { id: existingVariant.id },
          data: variantData,
        });
      } else {
        await prisma.globalProductVariant.create({
          data: { globalProductId: product.id, sku: v.sku, ...variantData },
        });
      }
    }
  }

  console.log(
    `✅ Global products seeded by industry: ${products.length} products (${created} new, ${updated} updated)`,
  );
}

async function seedPartnerData() {
  const ap = await prisma.state.upsert({
    where: { code: 'AP' },
    update: {},
    create: { code: 'AP', name: 'Andhra Pradesh', isActive: true },
  });

  const kadapa = await prisma.district.upsert({
    where: { stateId_code: { stateId: ap.id, code: 'KADAPA' } },
    update: {},
    create: { stateId: ap.id, code: 'KADAPA', name: 'Kadapa', isActive: true },
  });

  const rajampet = await prisma.mandal.upsert({
    where: { districtId_code: { districtId: kadapa.id, code: 'RAJAMPET' } },
    update: {},
    create: { districtId: kadapa.id, code: 'RAJAMPET', name: 'Rajampet', isActive: true },
  });
  console.log('✅ Territory masters seeded (AP → Kadapa → Rajampet)');

  const industry = await prisma.industry.findFirst({ where: { code: 'DISTRIBUTOR' } });
  if (!industry) return;

  let demoTenant = await prisma.tenant.findFirst({
    where: { email: 'demo@rameshagro.com' },
  });

  if (!demoTenant) {
    demoTenant = await prisma.tenant.create({
      data: {
        industryId: industry.id,
        businessName: 'Ramesh Agro Agencies',
        mobile: '9876500001',
        email: 'demo@rameshagro.com',
        gstin: '37AABCR1234A1Z5',
        status: 'ACTIVE',
      },
    });
    console.log('✅ Demo tenant: Ramesh Agro Agencies');
  }

  const tenantId = demoTenant.id;

  const routeA = await prisma.route.upsert({
    where: { tenantId_code: { tenantId, code: 'RJP-ROUTE-A' } },
    update: {},
    create: {
      tenantId,
      code: 'RJP-ROUTE-A',
      name: 'Rajampet Route A',
      stateId: ap.id,
      districtId: kadapa.id,
      mandalId: rajampet.id,
      isActive: true,
    },
  });

  const tags = ['VIP', 'Fast Payment', 'Premium Dealer'];
  const tagMap: Record<string, string> = {};
  for (const name of tags) {
    const tag = await prisma.businessPartnerTag.upsert({
      where: { tenantId_name: { tenantId, name } },
      update: {},
      create: { tenantId, name },
    });
    tagMap[name] = tag.id;
  }

  const existingPartner = await prisma.businessPartner.findFirst({
    where: { tenantId, code: 'SRI-LAK-0001' },
  });

  if (!existingPartner) {
    const partner = await prisma.businessPartner.create({
      data: {
        tenantId,
        code: 'SRI-LAK-0001',
        legalName: 'Sri Lakshmi Agencies',
        displayName: 'Sri Lakshmi Agencies',
        mobile: '9876543210',
        email: 'lakshmi@example.com',
        gstin: '37AABCS1234B1Z8',
        registrationType: 'REGISTERED',
        businessType: 'DISTRIBUTOR',
        customerClass: 'A',
        customerStatus: 'ACTIVE',
        creditLimit: 500000,
        paymentTermsDays: 30,
        isActive: true,
      },
    });

    await prisma.businessPartnerRole.createMany({
      data: [
        { businessPartnerId: partner.id, role: 'CUSTOMER' },
        { businessPartnerId: partner.id, role: 'VENDOR' },
      ],
    });

    await prisma.businessPartnerAddress.create({
      data: {
        businessPartnerId: partner.id,
        addressType: 'BILLING',
        addressLine1: 'Main Road, Rajampet',
        city: 'Rajampet',
        district: 'Kadapa',
        state: 'Andhra Pradesh',
        pincode: '516115',
        isDefault: true,
      },
    });

    await prisma.businessPartnerContact.create({
      data: {
        businessPartnerId: partner.id,
        name: 'Ramesh Kumar',
        designation: 'Owner',
        mobile: '9876543210',
        isPrimary: true,
      },
    });

    await prisma.businessPartnerTerritory.create({
      data: {
        businessPartnerId: partner.id,
        stateId: ap.id,
        districtId: kadapa.id,
        mandalId: rajampet.id,
        routeId: routeA.id,
      },
    });

    await prisma.businessPartnerTagMap.create({
      data: { businessPartnerId: partner.id, tagId: tagMap.VIP },
    });

    console.log('✅ Demo partner: Sri Lakshmi Agencies (CUSTOMER + VENDOR)');
  }

  const existingVendor = await prisma.businessPartner.findFirst({
    where: { tenantId, code: 'UPL-VEND-0001' },
  });

  if (!existingVendor) {
    const vendor = await prisma.businessPartner.create({
      data: {
        tenantId,
        code: 'UPL-VEND-0001',
        legalName: 'UPL India Limited',
        displayName: 'UPL Vendor',
        mobile: '9876501234',
        gstin: '27AAACU1234C1Z9',
        registrationType: 'REGISTERED',
        businessType: 'MANUFACTURER',
        customerStatus: 'ACTIVE',
        creditLimit: 0,
        paymentTermsDays: 45,
        isActive: true,
      },
    });
    await prisma.businessPartnerRole.create({
      data: { businessPartnerId: vendor.id, role: 'VENDOR' },
    });
    console.log('✅ Demo vendor: UPL India Limited');
  }
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
