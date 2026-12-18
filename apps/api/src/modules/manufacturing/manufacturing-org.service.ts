import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CustomerStatus, EntityStatus, ManufactureSupplyBillStatus } from '@gumasta/database';
import { parseLinkedLegalEntityId } from './manufacturing-org-internal-customer.util';
import { LegalEntityService } from '../tenant/legal-entity.service';
import { BusinessUnitService } from '../tenant/business-unit.service';
import {
  CreateBusinessUnitDto,
  CreateLegalEntityDto,
  PaginationQueryDto,
  UpdateLegalEntityDto,
} from '../tenant/dto/tenant.dto';
import { CreateTenantBrandDto, UpdateTenantBrandDto } from './dto/manufacturing.dto';
import { ManufacturingTreasuryBankService } from './manufacturing-treasury-bank.service';
import { ManufacturingOrgProvisionService } from './manufacturing-org-provision.service';

@Injectable()
export class ManufacturingOrgService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly legalEntities: LegalEntityService,
    private readonly businessUnits: BusinessUnitService,
    private readonly treasuryBanks: ManufacturingTreasuryBankService,
    private readonly orgProvision: ManufacturingOrgProvisionService,
  ) {}

  listLegalEntities(tenantId: string) {
    return this.legalEntities.list(tenantId);
  }

  async createLegalEntity(tenantId: string, dto: CreateLegalEntityDto, createdBy?: string) {
    const result = await this.legalEntities.create(tenantId, dto);
    const entity = result.legalEntity as {
      id: string;
      legalName: string;
      isPrimary: boolean;
      gstin?: string | null;
      state?: string | null;
      stateCode?: string | null;
      city?: string | null;
    };
    await this.treasuryBanks.ensureDefaultForLegalEntity(tenantId, {
      legalEntityId: entity.id,
      legalName: entity.legalName,
      isPrimary: entity.isPrimary,
    });
    let provision: Awaited<ReturnType<ManufacturingOrgProvisionService['provisionTradingUnit']>> | null =
      null;
    if (!entity.isPrimary) {
      provision = await this.orgProvision.provisionTradingUnit(tenantId, entity, createdBy);
    }
    return { ...result, provision };
  }

  updateLegalEntity(tenantId: string, id: string, dto: UpdateLegalEntityDto) {
    return this.legalEntities.update(tenantId, id, dto);
  }

  /** Remove duplicate / mistaken GST company (no sales bills). Cleans auto-provisioned brand, depot, bank, internal customer. */
  async deleteLegalEntity(tenantId: string, id: string) {
    const entity = await this.legalEntities.findOne(tenantId, id);

    const billCount = await this.prisma.manufactureSupplyBill.count({
      where: {
        tenantId,
        legalEntityId: id,
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
      },
    });
    if (billCount > 0) {
      throw new BadRequestException(
        'This company has sales bills. It cannot be removed from setup — contact support if you need to archive it.',
      );
    }

    const allEntities = await this.prisma.legalEntity.findMany({
      where: { tenantId, status: EntityStatus.ACTIVE },
    });
    if (entity.isPrimary) {
      const sameGstin = entity.gstin
        ? allEntities.filter(
            (e) => e.id !== id && (e.gstin ?? '').toUpperCase() === entity.gstin!.toUpperCase(),
          )
        : [];
      const otherPrimary = allEntities.filter((e) => e.id !== id && e.isPrimary);
      if (!sameGstin.length && !otherPrimary.length) {
        throw new BadRequestException('Cannot remove the only plant / HQ company.');
      }
    }

    const brands = await this.prisma.tenantBrand.findMany({
      where: { tenantId, legalEntityId: id },
      select: { id: true, code: true },
    });
    for (const brand of brands) {
      const prodCount = await this.prisma.tenantProduct.count({
        where: { tenantId, tenantBrandId: brand.id },
      });
      if (prodCount > 0) {
        throw new BadRequestException(
          `Brand ${brand.code} has products mapped — reassign products before removing this company.`,
        );
      }
    }

    const warehouseIds = (
      await this.prisma.warehouse.findMany({
        where: { tenantId, legalEntityId: id, deletedAt: null },
        select: { id: true },
      })
    ).map((w) => w.id);
    if (warehouseIds.length) {
      const retailCount = await this.prisma.manufactureRetailBranch.count({
        where: { tenantId, warehouseId: { in: warehouseIds } },
      });
      if (retailCount > 0) {
        throw new BadRequestException(
          'This company has retail outlets — remove or reassign branches before deleting.',
        );
      }
    }

    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.tenantBrand.deleteMany({ where: { tenantId, legalEntityId: id } });

      await tx.warehouse.updateMany({
        where: { tenantId, legalEntityId: id },
        data: { deletedAt: now, status: EntityStatus.INACTIVE },
      });
      await tx.branch.updateMany({
        where: { tenantId, legalEntityId: id },
        data: { deletedAt: now, status: EntityStatus.INACTIVE },
      });

      await tx.manufactureTreasuryBankAccount.updateMany({
        where: { tenantId, legalEntityId: id },
        data: { isActive: false, legalEntityId: null },
      });

      const partners = await tx.businessPartner.findMany({
        where: { tenantId, deletedAt: null },
        select: { id: true, customProfile: true },
        take: 2000,
      });
      const linkedIds = partners
        .filter((p) => parseLinkedLegalEntityId(p.customProfile) === id)
        .map((p) => p.id);
      if (linkedIds.length) {
        await tx.businessPartner.updateMany({
          where: { id: { in: linkedIds } },
          data: { deletedAt: now, isActive: false, customerStatus: CustomerStatus.INACTIVE },
        });
      }

      await tx.legalEntity.delete({ where: { id } });
    });

    return { removed: true, legalEntityId: id, legalName: entity.legalName };
  }

  /** Child GST saved but depot/brand step failed (e.g. missing DB migration) — idempotent retry. */
  async completeChildLegalEntitySetup(tenantId: string, legalEntityId: string, createdBy?: string) {
    const entity = await this.legalEntities.findOne(tenantId, legalEntityId);
    if (entity.isPrimary) {
      throw new BadRequestException('Plant / HQ does not use child trading auto-setup');
    }
    await this.treasuryBanks.ensureDefaultForLegalEntity(tenantId, {
      legalEntityId: entity.id,
      legalName: entity.legalName,
      isPrimary: false,
    });
    const provision = await this.orgProvision.provisionTradingUnit(
      tenantId,
      {
        id: entity.id,
        legalName: entity.legalName,
        gstin: entity.gstin,
        state: entity.state,
        stateCode: entity.stateCode,
        city: entity.city,
      },
      createdBy,
    );
    return { legalEntity: entity, provision };
  }

  listBusinessUnits(tenantId: string, query: PaginationQueryDto) {
    return this.businessUnits.findAll(tenantId, query);
  }

  async createBusinessUnit(tenantId: string, dto: CreateBusinessUnitDto, createdBy?: string) {
    const unit = await this.businessUnits.create(tenantId, dto, createdBy);
    const code = `${unit.code}-MAIN`.slice(0, 50);
    const dup = await this.prisma.branch.findFirst({
      where: { tenantId, code, deletedAt: null },
    });
    if (!dup) {
      await this.prisma.branch.create({
        data: {
          tenantId,
          businessUnitId: unit.id,
          name: unit.name,
          code,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
      });
    }
    return unit;
  }

  updateBusinessUnit(
    tenantId: string,
    id: string,
    dto: Partial<CreateBusinessUnitDto>,
    updatedBy?: string,
  ) {
    return this.businessUnits.update(tenantId, id, dto, updatedBy);
  }

  async listOrgBranches(tenantId: string) {
    const branches = await this.prisma.branch.findMany({
      where: { tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      select: {
        id: true,
        name: true,
        code: true,
        state: true,
        stateCode: true,
        city: true,
        legalEntityId: true,
        businessUnitId: true,
        businessUnit: { select: { id: true, name: true, code: true } },
      },
      orderBy: { name: 'asc' },
    });
    return { branches };
  }

  async updateOrgBranch(
    tenantId: string,
    branchId: string,
    dto: { legalEntityId?: string | null; businessUnitId?: string },
    updatedBy?: string,
  ) {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, tenantId, deletedAt: null },
    });
    if (!branch) throw new NotFoundException('Branch not found');

    if (dto.businessUnitId && dto.businessUnitId !== branch.businessUnitId) {
      const bu = await this.prisma.businessUnit.findFirst({
        where: { id: dto.businessUnitId, tenantId, deletedAt: null },
      });
      if (!bu) throw new NotFoundException('Business unit not found');
    }

    if (dto.legalEntityId) {
      await this.legalEntities.findOne(tenantId, dto.legalEntityId);
    }

    const updated = await this.prisma.branch.update({
      where: { id: branchId },
      data: {
        ...(dto.businessUnitId !== undefined && { businessUnitId: dto.businessUnitId }),
        ...(dto.legalEntityId !== undefined && {
          legalEntityId: dto.legalEntityId === null ? null : dto.legalEntityId,
        }),
        updatedBy,
      },
      select: {
        id: true,
        name: true,
        code: true,
        state: true,
        stateCode: true,
        legalEntityId: true,
        businessUnitId: true,
        businessUnit: { select: { id: true, name: true, code: true } },
      },
    });

    return { branch: updated };
  }

  async listBrands(tenantId: string, legalEntityId?: string) {
    const brands = await this.prisma.tenantBrand.findMany({
      where: {
        tenantId,
        status: EntityStatus.ACTIVE,
        ...(legalEntityId ? { legalEntityId } : {}),
      },
      orderBy: [{ legalEntityId: 'asc' }, { name: 'asc' }],
    });
    const entityIds = [
      ...new Set(brands.map((b) => b.legalEntityId).filter((id): id is string => Boolean(id))),
    ];
    const entities = entityIds.length
      ? await this.prisma.legalEntity.findMany({
          where: { tenantId, id: { in: entityIds } },
          select: { id: true, legalName: true },
        })
      : [];
    const entityNameById = new Map(entities.map((e) => [e.id, e.legalName]));
    return {
      brands: brands.map((b) => ({
        ...b,
        legalEntityName: b.legalEntityId ? entityNameById.get(b.legalEntityId) ?? null : null,
      })),
    };
  }

  async createBrand(tenantId: string, dto: CreateTenantBrandDto) {
    const legalEntityId = dto.legalEntityId?.trim() || null;
    if (legalEntityId) {
      await this.legalEntities.findOne(tenantId, legalEntityId);
    }

    const code = await this.resolveBrandCode(tenantId, dto.name, dto.code);

    if (dto.isPrimary && legalEntityId) {
      await this.prisma.tenantBrand.updateMany({
        where: { tenantId, legalEntityId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const brand = await this.prisma.tenantBrand.create({
      data: {
        tenantId,
        legalEntityId,
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        logoUrl: dto.logoUrl?.trim() || null,
        isPrimary: legalEntityId ? (dto.isPrimary ?? false) : false,
      },
    });
    return { brand };
  }

  private brandCodeFromName(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return words.map((w) => w[0]).join('').toUpperCase().slice(0, 12);
    }
    const compact = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return (compact || 'BRAND').slice(0, 12);
  }

  private async resolveBrandCode(tenantId: string, name: string, code?: string): Promise<string> {
    const base = (code?.trim() || this.brandCodeFromName(name)).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 50);
    if (!base) throw new BadRequestException('Brand name is required');
    let candidate = base;
    let suffix = 1;
    while (await this.prisma.tenantBrand.findFirst({ where: { tenantId, code: candidate } })) {
      candidate = `${base}${suffix++}`.slice(0, 50);
    }
    return candidate;
  }

  async updateBrand(tenantId: string, id: string, dto: UpdateTenantBrandDto) {
    const brand = await this.prisma.tenantBrand.findFirst({
      where: { id, tenantId },
    });
    if (!brand) throw new NotFoundException('Brand not found');

    if (dto.code && dto.code.trim().toUpperCase() !== brand.code) {
      const dup = await this.prisma.tenantBrand.findFirst({
        where: { tenantId, code: dto.code.trim().toUpperCase(), NOT: { id } },
      });
      if (dup) throw new BadRequestException('Brand code already exists');
    }

    if (dto.isPrimary) {
      await this.prisma.tenantBrand.updateMany({
        where: { tenantId, legalEntityId: brand.legalEntityId, isPrimary: true, NOT: { id } },
        data: { isPrimary: false },
      });
    }

    const updated = await this.prisma.tenantBrand.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl?.trim() || null } : {}),
        ...(dto.isPrimary !== undefined ? { isPrimary: dto.isPrimary } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return { brand: updated };
  }

  async deleteBrand(tenantId: string, id: string) {
    const brand = await this.prisma.tenantBrand.findFirst({
      where: { id, tenantId, status: EntityStatus.ACTIVE },
    });
    if (!brand) throw new NotFoundException('Brand not found');

    const productCount = await this.prisma.tenantProduct.count({
      where: { tenantId, tenantBrandId: id, deletedAt: null },
    });
    if (productCount > 0) {
      throw new BadRequestException(
        `Cannot delete — ${productCount} product(s) are linked to this brand. Reassign products in Catalog → Products first.`,
      );
    }

    await this.prisma.tenantBrand.update({
      where: { id },
      data: { status: EntityStatus.INACTIVE },
    });

    if (brand.isPrimary && brand.legalEntityId) {
      const next = await this.prisma.tenantBrand.findFirst({
        where: {
          tenantId,
          legalEntityId: brand.legalEntityId,
          status: EntityStatus.ACTIVE,
          NOT: { id },
        },
        orderBy: { createdAt: 'asc' },
      });
      if (next) {
        await this.prisma.tenantBrand.update({
          where: { id: next.id },
          data: { isPrimary: true },
        });
      }
    }

    return { ok: true, brandId: id };
  }
}
