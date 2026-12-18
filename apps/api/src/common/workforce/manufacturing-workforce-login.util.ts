import { UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';

function istDateYmd(d: Date): string {
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

/**
 * Block manufacturing workforce mobile login after exit / last working day.
 * Owners and logins without an employee profile are unchanged.
 */
export async function assertManufacturingWorkforceMayLogin(
  prisma: PrismaService,
  user: { id: string; tenantId: string | null },
): Promise<void> {
  if (!user.tenantId) return;

  const tenant = await prisma.tenant.findUnique({
    where: { id: user.tenantId },
    select: { industry: { select: { code: true } } },
  });
  if (tenant?.industry?.code !== 'MANUFACTURING') return;

  const employee = await prisma.manufactureEmployee.findFirst({
    where: { tenantId: user.tenantId, userId: user.id },
    select: {
      isActive: true,
      lastWorkingDate: true,
      fullName: true,
    },
  });
  if (!employee) return;

  if (!employee.isActive) {
    throw new UnauthorizedException(
      'Your employment has ended. App login is disabled — contact HR for full & final settlement.',
    );
  }

  if (employee.lastWorkingDate) {
    const today = istDateYmd(new Date());
    const lwd = istDateYmd(new Date(employee.lastWorkingDate));
    if (today > lwd) {
      throw new UnauthorizedException(
        `App login closed after last working day (${lwd}). Contact HR if you need pay or documents.`,
      );
    }
  }
}
