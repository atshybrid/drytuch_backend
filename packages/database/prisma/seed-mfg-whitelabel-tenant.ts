/**
 * Add a new MANUFACTURING tenant with white-label web domain.
 *
 * Required env (example):
 *   MFG_WL_BUSINESS_NAME="My Foods Pvt Ltd"
 *   MFG_WL_DOMAIN=myfoods.com
 *   MFG_WL_SLUG=myfoods
 *   MFG_WL_EMAIL=admin@myfoods.com
 *   MFG_WL_MOBILE=9876501234
 *   MFG_WL_MPIN=1234
 *
 * Run (after db:seed + custom_domain migration):
 *   pnpm --filter @gumasta/database db:seed-mfg-whitelabel
 */
import { EntityStatus, PrismaClient, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { loadRootEnv } from './load-env';

loadRootEnv();

const prisma = new PrismaClient();

function req(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

function normDomain(raw: string): string {
  return raw.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
}

async function main() {
  const businessName = req('MFG_WL_BUSINESS_NAME');
  const customDomain = normDomain(req('MFG_WL_DOMAIN'));
  const slug = req('MFG_WL_SLUG').toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const email = req('MFG_WL_EMAIL').toLowerCase();
  const mobile = req('MFG_WL_MOBILE').replace(/\D/g, '').slice(-10);
  const mpin = req('MFG_WL_MPIN').replace(/\D/g, '').slice(-4);
  if (mobile.length !== 10) throw new Error('MFG_WL_MOBILE must be 10 digits');
  if (mpin.length !== 4) throw new Error('MFG_WL_MPIN must be 4 digits');

  const industry = await prisma.industry.findFirst({
    where: { code: 'MANUFACTURING', deletedAt: null },
  });
  if (!industry) throw new Error('MANUFACTURING industry missing — run pnpm db:seed first');

  const domainClash = await prisma.manufactureSettings.findFirst({
    where: { customDomain },
  });
  if (domainClash) {
    throw new Error(`custom_domain already used by tenant ${domainClash.tenantId}`);
  }

  const existingBySlug = await prisma.manufactureSettings.findFirst({
    where: { slug },
  });
  if (existingBySlug) {
    const mpinHash = await bcrypt.hash(mpin, 12);
    const owner = await prisma.user.findFirst({
      where: { tenantId: existingBySlug.tenantId, mobile, deletedAt: null },
    });
    if (owner) {
      await prisma.user.update({ where: { id: owner.id }, data: { mpinHash } });
    }
    console.log('\n✅ Manufacturing white-label tenant already exists (slug unchanged)');
    console.log(`   tenantId:     ${existingBySlug.tenantId}`);
    console.log(`   web ERP:      https://${existingBySlug.customDomain ?? customDomain}/manufacturing/login`);
    console.log(`   owner login:  ${mobile} / MPIN ${mpin}  (tenant-scoped via host)\n`);
    return;
  }

  const tenant = await prisma.tenant.create({
    data: {
      industryId: industry.id,
      businessName,
      email,
      mobile,
      status: EntityStatus.ACTIVE,
    },
  });

  const freePlan = await prisma.plan.findFirst({ where: { code: 'FREE_TEST' } });
  if (freePlan) {
    await prisma.subscription.create({
      data: {
        tenantId: tenant.id,
        planId: freePlan.id,
        status: 'ACTIVE',
        startDate: new Date(),
      },
    });
  }

  await prisma.manufactureSettings.create({
    data: {
      tenantId: tenant.id,
      businessName,
      slug,
      customDomain,
      tagline: `${businessName} ERP`,
      state: 'Telangana',
      stateCode: '36',
      branchConfig: { enabled: true, subIndustry: 'honey' },
    },
  });

  let ownerRole = await prisma.role.findFirst({
    where: { tenantId: tenant.id, code: 'MFG_OWNER', deletedAt: null },
  });
  if (!ownerRole) {
    ownerRole = await prisma.role.create({
      data: {
        tenantId: tenant.id,
        code: 'MFG_OWNER',
        name: 'MFG OWNER',
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const mfgPerms = await prisma.permission.findMany({ where: { code: { startsWith: 'manufacture.' } } });
  for (const p of mfgPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: ownerRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: ownerRole.id, permissionId: p.id },
    });
  }

  const mpinHash = await bcrypt.hash(mpin, 12);
  const passwordHash = await bcrypt.hash(`Staging@${mpin}`, 12);
  const emailTaken = await prisma.user.findUnique({ where: { email } });
  if (emailTaken && emailTaken.tenantId !== tenant.id) {
    throw new Error(`Email ${email} already used by another tenant — set MFG_WL_EMAIL to a unique address`);
  }
  const user =
    (await prisma.user.findFirst({
      where: { tenantId: tenant.id, mobile, deletedAt: null },
    })) ??
    (emailTaken
      ? await prisma.user.update({
          where: { id: emailTaken.id },
          data: {
            tenantId: tenant.id,
            mobile,
            mpinHash,
            firstName: 'Owner',
            lastName: 'COF',
            userType: UserType.TENANT,
            status: EntityStatus.ACTIVE,
            deletedAt: null,
          },
        })
      : await prisma.user.create({
          data: {
            tenantId: tenant.id,
            email,
            mobile,
            mpinHash,
            passwordHash,
            firstName: 'Owner',
            lastName: 'COF',
            userType: UserType.TENANT,
            status: EntityStatus.ACTIVE,
          },
        }));
  if (user.mobile !== mobile || !user.mpinHash) {
    await prisma.user.update({
      where: { id: user.id },
      data: { mobile, mpinHash },
    });
  }

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: ownerRole.id } },
    update: {},
    create: { userId: user.id, roleId: ownerRole.id },
  });

  console.log('\n✅ Manufacturing white-label tenant created');
  console.log(`   tenantId:     ${tenant.id}`);
  console.log(`   business:     ${businessName}`);
  console.log(`   web ERP:      https://${customDomain}/manufacturing/login`);
  console.log(`   owner login:  ${mobile} / MPIN ${mpin}  (${email})`);
  console.log(`\n   Server env:   MFG_WHITELABEL_HOSTS=${customDomain}`);
  console.log(`   Optional:     MANUFACTURING_TENANT_ID=${tenant.id} (single-host only)\n`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
