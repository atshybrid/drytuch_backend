import { EntityStatus, WarehouseKind } from '@gumasta/database';
import type { PrismaService } from '../../common/prisma/prisma.service';

type EmployeeWithAssignments = {
  legalEntityId: string | null;
  warehouseAssignments: Array<{ warehouseId: string }>;
};

export async function resolveTradeDepotWarehouse(
  prisma: PrismaService,
  tenantId: string,
  employee: EmployeeWithAssignments,
) {
  const assignmentIds = employee.warehouseAssignments.map((a) => a.warehouseId);
  if (assignmentIds.length) {
    const assignedDepot = await prisma.warehouse.findFirst({
      where: {
        tenantId,
        id: { in: assignmentIds },
        deletedAt: null,
        warehouseKind: WarehouseKind.DEPOT,
        status: EntityStatus.ACTIVE,
      },
      orderBy: { createdAt: 'asc' },
    });
    if (assignedDepot) return assignedDepot;
  }

  if (!employee.legalEntityId) return null;

  return prisma.warehouse.findFirst({
    where: {
      tenantId,
      legalEntityId: employee.legalEntityId,
      deletedAt: null,
      warehouseKind: WarehouseKind.DEPOT,
      status: EntityStatus.ACTIVE,
    },
    orderBy: { createdAt: 'asc' },
  });
}
