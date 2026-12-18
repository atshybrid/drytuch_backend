import { Injectable } from '@nestjs/common';
import {
  AddressType,
  BusinessType,
  EntityStatus,
  PartnerRole,
  RegistrationType,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  internalCustomerPlaceholderMobile,
  mergeLinkedLegalEntityProfile,
  parseLinkedLegalEntityId,
} from './manufacturing-org-internal-customer.util';

function slugCode(legalName: string, max = 12) {
  const words = legalName.replace(/[^A-Za-z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0]).join('').toUpperCase().slice(0, max);
  }
  return (words[0] ?? 'UNIT').toUpperCase().slice(0, max);
}

@Injectable()
export class ManufacturingOrgProvisionService {
  constructor(private readonly prisma: PrismaService) {}

  /** Trading / child GST unit: default brand, BU, HO branch, depot warehouse. */
  async provisionTradingUnit(
    tenantId: string,
    entity: { id: string; legalName: string; gstin?: string | null; state?: string | null; stateCode?: string | null; city?: string | null },
    createdBy?: string,
  ) {
    const base = slugCode(entity.legalName);
    let buCode = `${base}-BU`.slice(0, 50);
    let suffix = 1;
    while (
      await this.prisma.businessUnit.findFirst({ where: { tenantId, code: buCode, deletedAt: null } })
    ) {
      buCode = `${base}-BU${suffix++}`.slice(0, 50);
    }

    const existingBrand = await this.prisma.tenantBrand.findFirst({
      where: { tenantId, legalEntityId: entity.id, status: EntityStatus.ACTIVE },
    });
    let brand = existingBrand;
    if (!brand) {
      let brandCode = base.slice(0, 50);
      let bSuffix = 1;
      while (await this.prisma.tenantBrand.findFirst({ where: { tenantId, code: brandCode } })) {
        brandCode = `${base}${bSuffix++}`.slice(0, 50);
      }
      brand = await this.prisma.tenantBrand.create({
        data: {
          tenantId,
          legalEntityId: entity.id,
          code: brandCode,
          name: `${entity.legalName} Brand`.slice(0, 255),
          isPrimary: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }

    const existingBu = await this.prisma.businessUnit.findFirst({
      where: { tenantId, name: entity.legalName, deletedAt: null },
    });
    const bu =
      existingBu ??
      (await this.prisma.businessUnit.create({
        data: {
          tenantId,
          name: entity.legalName.slice(0, 255),
          code: buCode,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
      }));

    const branchCode = `${base}-HO`.slice(0, 50);
    let branch = await this.prisma.branch.findFirst({
      where: { tenantId, legalEntityId: entity.id, deletedAt: null },
    });
    if (!branch) {
      let bCode = branchCode;
      let c = 1;
      while (await this.prisma.branch.findFirst({ where: { tenantId, code: bCode, deletedAt: null } })) {
        bCode = `${branchCode}${c++}`.slice(0, 50);
      }
      branch = await this.prisma.branch.create({
        data: {
          tenantId,
          businessUnitId: bu.id,
          legalEntityId: entity.id,
          name: `${entity.legalName} HO`.slice(0, 255),
          code: bCode,
          city: entity.city?.slice(0, 100) ?? null,
          state: entity.state?.slice(0, 100) ?? null,
          stateCode: entity.stateCode?.slice(0, 5) ?? null,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
      });
    }

    const whCode = `${base}-DEPOT`.slice(0, 50);
    let warehouse = await this.prisma.warehouse.findFirst({
      where: { tenantId, legalEntityId: entity.id, deletedAt: null },
    });
    if (!warehouse) {
      let wCode = whCode;
      let w = 1;
      while (await this.prisma.warehouse.findFirst({ where: { tenantId, code: wCode, deletedAt: null } })) {
        wCode = `${whCode}${w++}`.slice(0, 50);
      }
      warehouse = await this.prisma.warehouse.create({
        data: {
          tenantId,
          businessUnitId: bu.id,
          branchId: branch.id,
          legalEntityId: entity.id,
          name: `${entity.legalName} Depot`.slice(0, 255),
          code: wCode,
          warehouseKind: WarehouseKind.DEPOT,
          gstin: entity.gstin?.slice(0, 20) ?? null,
          state: entity.state?.slice(0, 100) ?? null,
          stateCode: entity.stateCode?.slice(0, 5) ?? null,
          city: entity.city?.slice(0, 100) ?? null,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
      });
    }

    const internalCustomer = await this.ensureInternalCustomerForLegalEntity(
      tenantId,
      {
        id: entity.id,
        legalName: entity.legalName,
        gstin: entity.gstin ?? null,
        pan: null,
        state: entity.state ?? null,
        stateCode: entity.stateCode ?? null,
        city: entity.city ?? null,
        address: null,
        pincode: null,
      },
      createdBy,
    );

    return {
      brand: { id: brand.id, name: brand.name, code: brand.code },
      businessUnit: { id: bu.id, code: bu.code, name: bu.name },
      branch: { id: branch.id, code: branch.code, name: branch.name },
      warehouse: { id: warehouse.id, code: warehouse.code, name: warehouse.name },
      internalCustomer,
    };
  }

  /**
   * B2B customer on manufacturing books for inter-company sales (invoice + credit + collect).
   * Created automatically when a child GST company is provisioned.
   */
  async ensureInternalCustomerForLegalEntity(
    tenantId: string,
    entity: {
      id: string;
      legalName: string;
      gstin?: string | null;
      pan?: string | null;
      state?: string | null;
      stateCode?: string | null;
      city?: string | null;
      address?: string | null;
      pincode?: string | null;
    },
    createdBy?: string,
  ) {
    const legal = await this.prisma.legalEntity.findFirst({
      where: { id: entity.id, tenantId },
      select: { id: true, isPrimary: true, legalName: true, gstin: true, pan: true, state: true, stateCode: true, city: true, address: true, pincode: true },
    });
    if (!legal || legal.isPrimary) return null;

    const allCustomers = await this.prisma.businessPartner.findMany({
      where: {
        tenantId,
        deletedAt: null,
        roles: { some: { role: { in: [PartnerRole.CUSTOMER, PartnerRole.CUSTOMER_VENDOR] } } },
      },
      include: { roles: true, addresses: true },
      take: 500,
    });

    const byLink = allCustomers.find((p) => parseLinkedLegalEntityId(p.customProfile) === legal.id);
    const gstin = (entity.gstin ?? legal.gstin)?.trim().toUpperCase() || null;
    const byGstin = gstin
      ? allCustomers.find((p) => (p.gstin ?? '').toUpperCase() === gstin)
      : undefined;
    const existing = byLink ?? byGstin;

    if (existing) {
      const needsProfile = parseLinkedLegalEntityId(existing.customProfile) !== legal.id;
      const needsName =
        existing.legalName !== legal.legalName || existing.displayName !== legal.legalName;
      if (needsProfile || needsName || (gstin && existing.gstin !== gstin)) {
        await this.prisma.businessPartner.update({
          where: { id: existing.id },
          data: {
            legalName: legal.legalName.slice(0, 255),
            displayName: legal.legalName.slice(0, 255),
            ...(gstin ? { gstin } : {}),
            ...(needsProfile
              ? { customProfile: mergeLinkedLegalEntityProfile(existing.customProfile, legal.id) }
              : {}),
            remarks: existing.remarks?.includes('Group child')
              ? existing.remarks
              : [existing.remarks?.trim(), 'Group child company — internal B2B sales'].filter(Boolean).join('\n'),
          },
        });
      }
      return {
        id: existing.id,
        code: existing.code,
        displayName: legal.legalName,
        legalEntityId: legal.id,
      };
    }

    const base = slugCode(legal.legalName);
    let code = `GRP-${base}`.slice(0, 50);
    let c = 1;
    while (
      await this.prisma.businessPartner.findFirst({
        where: { tenantId, code, deletedAt: null },
      })
    ) {
      code = `GRP-${base}${c++}`.slice(0, 50);
    }

    const mobile = internalCustomerPlaceholderMobile(legal.id);
    const stateCode =
      (entity.stateCode ?? legal.stateCode)?.trim().slice(0, 2) ||
      (gstin && gstin.length >= 2 ? gstin.slice(0, 2) : null);

    const created = await this.prisma.businessPartner.create({
      data: {
        tenantId,
        code,
        legalName: legal.legalName.slice(0, 255),
        displayName: legal.legalName.slice(0, 255),
        mobile,
        gstin,
        pan: (entity.pan ?? legal.pan)?.trim().toUpperCase() || null,
        registrationType: gstin ? RegistrationType.REGISTERED : RegistrationType.UNREGISTERED,
        stateCode,
        businessType: BusinessType.B2B,
        creditLimit: 50_000_000,
        paymentTermsDays: 30,
        remarks: 'Group child company — internal B2B sales (auto-created with child GST unit)',
        customProfile: mergeLinkedLegalEntityProfile(null, legal.id),
        createdBy,
        roles: { create: [{ role: PartnerRole.CUSTOMER }] },
        addresses:
          entity.address || legal.address
            ? {
                create: {
                  addressType: AddressType.BILLING,
                  addressLine1: (entity.address ?? legal.address ?? legal.legalName).slice(0, 255),
                  city: entity.city ?? legal.city,
                  state: entity.state ?? legal.state,
                  pincode: entity.pincode ?? legal.pincode,
                  country: 'India',
                  isDefault: true,
                },
              }
            : undefined,
      },
    });

    return {
      id: created.id,
      code: created.code,
      displayName: created.displayName,
      legalEntityId: legal.id,
    };
  }

  /** Backfill internal customers for all active child legal entities. */
  async ensureAllChildInternalCustomers(tenantId: string, createdBy?: string) {
    const children = await this.prisma.legalEntity.findMany({
      where: { tenantId, status: EntityStatus.ACTIVE, isPrimary: false },
    });
    const results = [];
    for (const ent of children) {
      const row = await this.ensureInternalCustomerForLegalEntity(tenantId, ent, createdBy);
      if (row) results.push(row);
    }
    return { customers: results };
  }
}
