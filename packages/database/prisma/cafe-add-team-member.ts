/**
 * Add / re-home a cafe team login (mobile + MPIN + role).
 *
 *   pnpm --filter @gumasta/database db:cafe-add-member -- --mobile 7997991040 --mpin 1040
 */
import { EntityStatus, PrismaClient, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { loadRootEnv } from './load-env';

loadRootEnv();

const prisma = new PrismaClient();

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(name);
  if (i === -1 || !process.argv[i + 1]) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing ${name}`);
  }
  return process.argv[i + 1]!;
}

async function main() {
  const tenantSlug = arg('--tenant', 'master-cafe');
  const mobile = arg('--mobile');
  const mpin = arg('--mpin');
  const roleCode = arg('--role', 'TENANT_ADMIN');
  const firstName = arg('--first', 'Cafe');
  const lastName = arg('--last', 'Admin');
  const email = arg('--email', `${mobile}@cafe.local`).toLowerCase();

  if (!/^[6-9]\d{9}$/.test(mobile)) throw new Error('Invalid mobile');
  if (!/^\d{4,6}$/.test(mpin)) throw new Error('MPIN must be 4–6 digits');

  const cafeSettings = await prisma.cafeSettings.findFirst({
    where: { slug: tenantSlug },
  });
  if (!cafeSettings) {
    throw new Error(`Cafe tenant not found for slug "${tenantSlug}"`);
  }
  const tenantId = cafeSettings.tenantId;
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error('Tenant missing for cafe settings');

  const role = await prisma.role.findFirst({
    where: { tenantId, code: roleCode, deletedAt: null },
  });
  if (!role) {
    throw new Error(`Role ${roleCode} not found — run pnpm db:seed-cafe-master`);
  }

  const existing = await prisma.user.findFirst({ where: { mobile, deletedAt: null } });
  if (existing && existing.tenantId !== tenantId) {
    console.warn(`Re-homing ${mobile} from tenant ${existing.tenantId} → ${tenantId}`);
  }

  const mpinHash = await bcrypt.hash(mpin, 12);
  const passwordHash = await bcrypt.hash('Staff@12345', 12);

  let user = await prisma.user.findFirst({ where: { mobile, deletedAt: null } });
  if (user) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        tenantId,
        email,
        firstName,
        lastName,
        mpinHash,
        passwordHash,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        mpinMustChange: false,
      },
    });
  } else {
    user = await prisma.user.create({
      data: {
        mobile,
        email,
        firstName,
        lastName,
        mpinHash,
        passwordHash,
        userType: UserType.TENANT,
        tenantId,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  const staffRole =
    roleCode === 'TENANT_ADMIN' ? 'ADMIN' : roleCode.replace(/^CAFE_/, '') || 'CASHIER';
  const existingStaff = await prisma.cafeStaff.findFirst({ where: { tenantId, mobile } });
  if (existingStaff) {
    await prisma.cafeStaff.update({
      where: { id: existingStaff.id },
      data: { name: `${firstName} ${lastName}`.trim(), role: staffRole, isActive: true },
    });
  } else {
    await prisma.cafeStaff.create({
      data: {
        tenantId,
        mobile,
        name: `${firstName} ${lastName}`.trim(),
        role: staffRole,
      },
    });
  }

  console.log('✅ Cafe team member ready');
  console.log(`   Cafe: ${cafeSettings.cafeName} (${tenantSlug})`);
  console.log(`   Mobile: ${mobile}  MPIN: ${mpin}`);
  console.log(`   Role: ${roleCode}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
