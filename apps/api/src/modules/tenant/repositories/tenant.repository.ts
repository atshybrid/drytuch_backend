import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EntityStatus } from '@gumasta/database';

@Injectable()
export class TenantRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  // Tenants
  createTenant(data: {
    industryId: string;
    businessName: string;
    gstin?: string;
    pan?: string;
    mobile: string;
    email: string;
    createdBy?: string;
  }) {
    return this.prisma.tenant.create({ data: { ...data, status: EntityStatus.PENDING } });
  }

  findTenants(skip: number, take: number, search?: string) {
    return this.prisma.tenant.findMany({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { businessName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: { industry: true, subscription: { include: { plan: true } } },
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    });
  }

  countTenants(search?: string) {
    return this.prisma.tenant.count({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { businessName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
    });
  }

  findTenantById(id: string) {
    return this.prisma.tenant.findFirst({
      where: { id, ...this.notDeleted },
      include: {
        industry: true,
        subscription: { include: { plan: true } },
        businessUnits: { where: this.notDeleted },
        branches: { where: this.notDeleted },
        warehouses: { where: this.notDeleted },
      },
    });
  }

  updateTenant(id: string, data: object, updatedBy?: string) {
    return this.prisma.tenant.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  softDeleteTenant(id: string, updatedBy?: string) {
    return this.prisma.tenant.update({
      where: { id },
      data: { deletedAt: new Date(), status: EntityStatus.INACTIVE, updatedBy },
    });
  }

  // Business Units
  createBusinessUnit(data: {
    tenantId: string;
    name: string;
    code: string;
    createdBy?: string;
  }) {
    return this.prisma.businessUnit.create({ data });
  }

  findBusinessUnits(tenantId: string, skip: number, take: number) {
    return this.prisma.businessUnit.findMany({
      where: { tenantId, ...this.notDeleted },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  countBusinessUnits(tenantId: string) {
    return this.prisma.businessUnit.count({ where: { tenantId, ...this.notDeleted } });
  }

  findBusinessUnitById(id: string, tenantId: string) {
    return this.prisma.businessUnit.findFirst({
      where: { id, tenantId, ...this.notDeleted },
    });
  }

  updateBusinessUnit(id: string, data: object, updatedBy?: string) {
    return this.prisma.businessUnit.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  // Branches
  createBranch(data: {
    tenantId: string;
    businessUnitId: string;
    name: string;
    code: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    createdBy?: string;
  }) {
    return this.prisma.branch.create({ data });
  }

  findBranches(tenantId: string, skip: number, take: number, businessUnitId?: string) {
    return this.prisma.branch.findMany({
      where: {
        tenantId,
        ...this.notDeleted,
        ...(businessUnitId && { businessUnitId }),
      },
      include: { businessUnit: true },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  countBranches(tenantId: string, businessUnitId?: string) {
    return this.prisma.branch.count({
      where: {
        tenantId,
        ...this.notDeleted,
        ...(businessUnitId && { businessUnitId }),
      },
    });
  }

  findBranchById(id: string, tenantId: string) {
    return this.prisma.branch.findFirst({
      where: { id, tenantId, ...this.notDeleted },
      include: { businessUnit: true },
    });
  }

  updateBranch(id: string, data: object, updatedBy?: string) {
    return this.prisma.branch.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  // Warehouses
  createWarehouse(data: {
    tenantId: string;
    businessUnitId: string;
    branchId: string;
    name: string;
    code: string;
    address?: string;
    createdBy?: string;
  }) {
    return this.prisma.warehouse.create({ data });
  }

  findWarehouses(tenantId: string, skip: number, take: number, branchId?: string) {
    return this.prisma.warehouse.findMany({
      where: {
        tenantId,
        ...this.notDeleted,
        ...(branchId && { branchId }),
      },
      include: { branch: true, businessUnit: true },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  countWarehouses(tenantId: string, branchId?: string) {
    return this.prisma.warehouse.count({
      where: {
        tenantId,
        ...this.notDeleted,
        ...(branchId && { branchId }),
      },
    });
  }

  findWarehouseById(id: string, tenantId: string) {
    return this.prisma.warehouse.findFirst({
      where: { id, tenantId, ...this.notDeleted },
      include: { branch: true, businessUnit: true },
    });
  }

  updateWarehouse(id: string, data: object, updatedBy?: string) {
    return this.prisma.warehouse.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  // Legal entities (state GST companies)
  findLegalEntities(tenantId: string) {
    return this.prisma.legalEntity.findMany({
      where: { tenantId, status: EntityStatus.ACTIVE },
      orderBy: [{ isPrimary: 'desc' }, { legalName: 'asc' }],
    });
  }

  findLegalEntityById(id: string, tenantId: string) {
    return this.prisma.legalEntity.findFirst({
      where: { id, tenantId, status: EntityStatus.ACTIVE },
    });
  }

  createLegalEntity(data: {
    tenantId: string;
    legalName: string;
    gstin?: string | null;
    pan?: string | null;
    stateCode?: string | null;
    address?: string | null;
    city?: string | null;
    district?: string | null;
    state?: string | null;
    pincode?: string | null;
    isGstRegistered?: boolean;
    isPrimary?: boolean;
  }) {
    return this.prisma.legalEntity.create({ data });
  }

  updateLegalEntity(id: string, data: object) {
    return this.prisma.legalEntity.update({
      where: { id },
      data,
    });
  }

  clearPrimaryLegalEntity(tenantId: string, exceptId?: string) {
    return this.prisma.legalEntity.updateMany({
      where: {
        tenantId,
        isPrimary: true,
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      data: { isPrimary: false },
    });
  }
}
