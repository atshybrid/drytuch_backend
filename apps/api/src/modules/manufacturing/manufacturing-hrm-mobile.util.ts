import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../common/prisma/prisma.service';

export function normalizeTenDigitMobile(raw?: string | null): string {
  return (raw ?? '').replace(/\D/g, '').slice(-10);
}

export function isValidIndianMobile10(mobile10: string): boolean {
  return /^[6-9]\d{9}$/.test(mobile10);
}

type Occupant =
  | { kind: 'employee'; id: string; label: string; hasLogin: boolean }
  | { kind: 'user'; id: string; label: string }
  | { kind: 'partner'; id: string; label: string };

/** Who already uses this mobile in the tenant (workforce + login + CRM). */
export async function findTenantMobileOccupants(
  prisma: PrismaService,
  tenantId: string,
  mobile10: string,
  exclude?: { employeeId?: string; userId?: string },
): Promise<Occupant[]> {
  if (!isValidIndianMobile10(mobile10)) return [];

  const occupants: Occupant[] = [];

  const employees = await prisma.manufactureEmployee.findMany({
    where: {
      tenantId,
      isActive: true,
      mobile: { not: null },
      ...(exclude?.employeeId ? { NOT: { id: exclude.employeeId } } : {}),
    },
    select: {
      id: true,
      fullName: true,
      employeeCode: true,
      mobile: true,
      userId: true,
    },
  });
  for (const e of employees) {
    if (normalizeTenDigitMobile(e.mobile) !== mobile10) continue;
    occupants.push({
      kind: 'employee',
      id: e.id,
      label: `${e.fullName} (${e.employeeCode})`,
      hasLogin: Boolean(e.userId),
    });
  }

  const user = await prisma.user.findFirst({
    where: {
      tenantId,
      mobile: mobile10,
      deletedAt: null,
      ...(exclude?.userId ? { NOT: { id: exclude.userId } } : {}),
    },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  if (user) {
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;
    occupants.push({ kind: 'user', id: user.id, label: name });
  }

  const partners = await prisma.businessPartner.findMany({
    where: {
      tenantId,
      deletedAt: null,
      isActive: true,
      OR: [{ mobile: { endsWith: mobile10 } }, { alternateMobile: { endsWith: mobile10 } }],
    },
    select: {
      id: true,
      displayName: true,
      legalName: true,
      mobile: true,
      alternateMobile: true,
    },
    take: 50,
  });
  for (const p of partners) {
    const m = normalizeTenDigitMobile(p.mobile);
    const alt = normalizeTenDigitMobile(p.alternateMobile);
    if (m !== mobile10 && alt !== mobile10) continue;
    occupants.push({
      kind: 'partner',
      id: p.id,
      label: p.displayName || p.legalName,
    });
  }

  return occupants;
}

/**
 * One active employee per mobile per tenant (all GST units).
 * Login user mobile is unique per tenant (DB @@unique tenantId+mobile).
 * Same mobile may exist on a different tenant / industry (separate company on platform).
 */
export async function assertEmployeeMobileAvailable(
  prisma: PrismaService,
  tenantId: string,
  mobileRaw: string | undefined | null,
  opts: { employeeId?: string; userId?: string; forLogin?: boolean },
) {
  const mobile10 = normalizeTenDigitMobile(mobileRaw);
  if (!mobile10) return { mobile10: '', partnerAlso: null as string | null };
  if (!isValidIndianMobile10(mobile10)) {
    throw new ConflictException('Enter a valid 10-digit Indian mobile number');
  }

  const occupants = await findTenantMobileOccupants(prisma, tenantId, mobile10, {
    employeeId: opts.employeeId,
    userId: opts.userId,
  });

  const otherEmployees = occupants.filter((o) => o.kind === 'employee');
  if (otherEmployees.length) {
    const first = otherEmployees[0]!;
    throw new ConflictException(
      `Mobile ${mobile10} is already used by employee ${first.label}. ` +
        'Each person needs a unique mobile for HRM and app login across the whole company (including child units).',
    );
  }

  const otherUsers = occupants.filter((o) => o.kind === 'user');
  if (otherUsers.length && opts.forLogin) {
    const linked = await prisma.manufactureEmployee.findFirst({
      where: {
        tenantId,
        userId: otherUsers[0]!.id,
        isActive: true,
        ...(opts.employeeId ? { NOT: { id: opts.employeeId } } : {}),
      },
      select: { fullName: true, employeeCode: true },
    });
    if (linked) {
      throw new ConflictException(
        `This mobile is the app login for ${linked.fullName} (${linked.employeeCode}). ` +
          'Change their record or use a different number.',
      );
    }
  }

  const partners = occupants.filter((o) => o.kind === 'partner');
  const partnerAlso = partners.length === 1 ? partners[0]!.label : partners.length > 1 ? 'multiple dealers' : null;

  return { mobile10, partnerAlso };
}
