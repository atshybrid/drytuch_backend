import { EntityStatus } from '@gumasta/database';
import type { PrismaService } from '../../common/prisma/prisma.service';

/** Resolve identity branch for a GST legal entity (unit admin JWT scope). */
export async function resolveIdentityBranchForLegalEntity(
  prisma: PrismaService,
  tenantId: string,
  legalEntityId: string,
) {
  const candidates = await prisma.branch.findMany({
    where: { tenantId, legalEntityId, deletedAt: null, status: EntityStatus.ACTIVE },
    orderBy: { code: 'asc' },
  });
  if (!candidates.length) return null;
  return (
    candidates.find((b) => /MAIN|HQ|PLANT-1/i.test(b.code)) ??
    candidates[0]
  );
}

/**
 * Wire login user → identity branch so JWT carries legalEntityId (child-company desk).
 * Priority: retail outlet → employee.legalEntityId → primary warehouse branch.
 */
export async function syncUserOrgFromEmployee(
  prisma: PrismaService,
  tenantId: string,
  employeeId: string,
) {
  const employee = await prisma.manufactureEmployee.findFirst({
    where: { id: employeeId, tenantId },
    include: {
      retailBranchStaff: {
        where: { approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
        orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
        include: { retailBranch: { select: { branchId: true } } },
      },
      warehouseAssignments: {
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      },
    },
  });
  if (!employee?.userId) return;

  let branchId: string | null = null;
  const retailBranchId = employee.retailBranchStaff[0]?.retailBranch?.branchId;
  if (retailBranchId) {
    branchId = retailBranchId;
  } else if (employee.legalEntityId) {
    const branch = await resolveIdentityBranchForLegalEntity(prisma, tenantId, employee.legalEntityId);
    branchId = branch?.id ?? null;
  } else {
    const whId = employee.warehouseAssignments[0]?.warehouseId;
    if (whId) {
      const wh = await prisma.warehouse.findFirst({
        where: { id: whId, tenantId },
        select: { branchId: true },
      });
      if (wh?.branchId) branchId = wh.branchId;
    }
  }

  if (branchId) {
    await prisma.user.update({
      where: { id: employee.userId },
      data: { branchId },
    });
  }
}
