/**
 * Upsert Gumasta platform Super Admin (email + password login).
 * Usage (from repo root):
 *   PLATFORM_OWNER_EMAIL=you@example.com PLATFORM_OWNER_PASSWORD='secret' \
 *     pnpm --filter @gumasta/database exec ts-node --compiler-options '{"module":"CommonJS"}' prisma/upsert-platform-owner.ts
 */
import { PrismaClient, EntityStatus, UserType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { loadRootEnv } from './load-env';

loadRootEnv();

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`Missing env: ${name}`);
    process.exit(1);
  }
  return v;
}

const email = requireEnv('PLATFORM_OWNER_EMAIL').toLowerCase();
const ownerPassword = requireEnv('PLATFORM_OWNER_PASSWORD');

const prisma = new PrismaClient();

async function main() {
  const superAdminRole = await prisma.role.findFirst({
    where: { code: 'SUPER_ADMIN', tenantId: null, deletedAt: null },
  });
  if (!superAdminRole) {
    throw new Error('SUPER_ADMIN role missing — run main db seed first');
  }

  const passwordHash = await bcrypt.hash(ownerPassword, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      userType: UserType.PLATFORM,
      status: EntityStatus.ACTIVE,
      tenantId: null,
    },
    create: {
      email,
      passwordHash,
      firstName: 'Platform',
      lastName: 'Owner',
      userType: UserType.PLATFORM,
      status: EntityStatus.ACTIVE,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: user.id, roleId: superAdminRole.id },
  });

  console.log(`✅ Platform Super Admin ready: ${email}`);
  console.log('   Sign in at https://gumasta.amoghnya.in/login (email + password)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
