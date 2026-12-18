import { Prisma } from '@gumasta/database';
import type { PrismaService } from '../../common/prisma/prisma.service';

export type WarehouseOrgContext = {
  warehouseId: string;
  branchId: string;
  businessUnitId: string;
  legalEntityId: string | null;
  legalEntityName?: string | null;
  businessUnitName?: string | null;
};

export async function resolveWarehouseOrgContext(
  prisma: PrismaService | Prisma.TransactionClient,
  tenantId: string,
  warehouseId?: string | null,
): Promise<WarehouseOrgContext | null> {
  if (!warehouseId) return null;
  const wh = await prisma.warehouse.findFirst({
    where: { id: warehouseId, tenantId, deletedAt: null },
    select: {
      id: true,
      branchId: true,
      businessUnitId: true,
      legalEntityId: true,
      branch: { select: { legalEntityId: true } },
      businessUnit: { select: { name: true } },
    },
  });
  if (!wh) return null;
  const legalEntityId = wh.legalEntityId ?? wh.branch.legalEntityId ?? null;
  let legalEntityName: string | null = null;
  if (legalEntityId) {
    const entity = await prisma.legalEntity.findFirst({
      where: { id: legalEntityId, tenantId },
      select: { legalName: true },
    });
    legalEntityName = entity?.legalName ?? null;
  }
  return {
    warehouseId: wh.id,
    branchId: wh.branchId,
    businessUnitId: wh.businessUnitId,
    legalEntityId,
    legalEntityName,
    businessUnitName: wh.businessUnit?.name ?? null,
  };
}

export async function resolveRetailBranchOrgContext(
  prisma: PrismaService | Prisma.TransactionClient,
  tenantId: string,
  retailBranchId?: string | null,
): Promise<WarehouseOrgContext | null> {
  if (!retailBranchId) return null;
  const rb = await prisma.manufactureRetailBranch.findFirst({
    where: { id: retailBranchId, tenantId },
    select: { warehouseId: true, branchId: true },
  });
  if (!rb) return null;
  return resolveWarehouseOrgContext(prisma, tenantId, rb.warehouseId);
}
