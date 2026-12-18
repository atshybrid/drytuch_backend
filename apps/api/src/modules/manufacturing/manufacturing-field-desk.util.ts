import { EntityStatus } from '@gumasta/database';
import type { PrismaService } from '../../common/prisma/prisma.service';

/** Company / child-unit stock location — not tied to a retail outlet. */
export async function resolveFieldRepWarehouse(
  prisma: PrismaService,
  tenantId: string,
  employee: {
    id: string;
    legalEntityId: string | null;
    warehouseAssignments: Array<{ warehouseId: string; isPrimary: boolean }>;
  },
) {
  const primaryAssign = employee.warehouseAssignments.find((a) => a.isPrimary);
  const assignId = primaryAssign?.warehouseId ?? employee.warehouseAssignments[0]?.warehouseId;
  if (assignId) {
    const wh = await prisma.warehouse.findFirst({
      where: { id: assignId, tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      select: { id: true, name: true, code: true, legalEntityId: true, branchId: true },
    });
    if (wh) return wh;
  }

  const legalEntityId = employee.legalEntityId;
  if (legalEntityId) {
    const wh = await prisma.warehouse.findFirst({
      where: {
        tenantId,
        deletedAt: null,
        status: EntityStatus.ACTIVE,
        OR: [{ legalEntityId }, { branch: { legalEntityId } }],
      },
      orderBy: [{ warehouseKind: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true, code: true, legalEntityId: true, branchId: true },
    });
    if (wh) return wh;
  }

  const fallback = await prisma.warehouse.findFirst({
    where: { tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, code: true, legalEntityId: true, branchId: true },
  });
  return fallback;
}
