import { Injectable } from '@nestjs/common';
import {
  Prisma,
  PartnerRole,
  CustomerStatus,
  CustomerClass,
  RegistrationType,
} from '@gumasta/database';
import { PrismaService } from '../../../../common/prisma/prisma.service';

export const PARTNER_INCLUDE = {
  roles: true,
  addresses: { where: { deletedAt: null } },
  contacts: { where: { deletedAt: null } },
  territories: {
    include: { state: true, district: true, mandal: true, route: true },
  },
  salesmen: true,
  tagMaps: { include: { tag: true } },
} as const;

export interface PartnerSearchFilters {
  tenantId: string;
  search?: string;
  role?: PartnerRole;
  filter?: string;
  routeId?: string;
  tagId?: string;
  customerStatus?: CustomerStatus;
  customerClass?: CustomerClass;
  skip: number;
  take: number;
}

@Injectable()
export class BusinessPartnerRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  buildWhere(filters: Omit<PartnerSearchFilters, 'skip' | 'take'>): Prisma.BusinessPartnerWhereInput {
    const where: Prisma.BusinessPartnerWhereInput = {
      tenantId: filters.tenantId,
      ...this.notDeleted,
    };
    const andConditions: Prisma.BusinessPartnerWhereInput[] = [];

    if (filters.search) {
      andConditions.push({
        OR: [
          { displayName: { contains: filters.search, mode: 'insensitive' } },
          { legalName: { contains: filters.search, mode: 'insensitive' } },
          { mobile: { contains: filters.search } },
          { code: { contains: filters.search, mode: 'insensitive' } },
          { gstin: { contains: filters.search, mode: 'insensitive' } },
          { pan: { contains: filters.search, mode: 'insensitive' } },
          { tagMaps: { some: { tag: { name: { contains: filters.search, mode: 'insensitive' } } } } },
          {
            territories: {
              some: { route: { name: { contains: filters.search, mode: 'insensitive' } } },
            },
          },
        ],
      });
    }

    if (filters.role) {
      where.roles = { some: { role: filters.role } };
    }

    if (filters.routeId) {
      where.territories = { some: { routeId: filters.routeId } };
    }

    if (filters.tagId) {
      where.tagMaps = { some: { tagId: filters.tagId } };
    }

    if (filters.customerStatus) {
      where.customerStatus = filters.customerStatus;
    }

    if (filters.customerClass) {
      where.customerClass = filters.customerClass;
    }

    switch (filters.filter) {
      case 'customers':
        where.roles = { some: { role: { in: [PartnerRole.CUSTOMER, PartnerRole.CUSTOMER_VENDOR] } } };
        break;
      case 'vendors':
        where.roles = { some: { role: { in: [PartnerRole.VENDOR, PartnerRole.CUSTOMER_VENDOR] } } };
        break;
      case 'transporters':
        where.roles = { some: { role: PartnerRole.TRANSPORTER } };
        break;
      case 'agents':
        where.roles = { some: { role: PartnerRole.AGENT } };
        break;
      case 'registered':
        where.registrationType = RegistrationType.REGISTERED;
        break;
      case 'unregistered':
        where.registrationType = RegistrationType.UNREGISTERED;
        break;
      case 'inactive':
        andConditions.push({
          OR: [{ customerStatus: CustomerStatus.INACTIVE }, { isActive: false }],
        });
        break;
      case 'blocked':
        where.customerStatus = CustomerStatus.BLOCKED;
        break;
    }

    if (andConditions.length) {
      where.AND = andConditions;
    }

    return where;
  }

  createWithRelations(data: {
    partner: Prisma.BusinessPartnerCreateInput;
    roles: PartnerRole[];
    addresses?: Prisma.BusinessPartnerAddressCreateWithoutBusinessPartnerInput[];
    contacts?: Prisma.BusinessPartnerContactCreateWithoutBusinessPartnerInput[];
    territories?: Array<{
      stateId: string;
      districtId?: string;
      mandalId?: string;
      routeId?: string;
      createdBy?: string;
    }>;
    tagIds?: string[];
    salesmanUserIds?: string[];
    createdBy?: string;
  }) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const partner = await tx.businessPartner.create({ data: data.partner });

      if (data.roles.length) {
        await tx.businessPartnerRole.createMany({
          data: data.roles.map((role) => ({
            businessPartnerId: partner.id,
            role,
            createdBy: data.createdBy,
          })),
        });
      }

      if (data.addresses?.length) {
        for (const addr of data.addresses) {
          await tx.businessPartnerAddress.create({
            data: { ...addr, businessPartnerId: partner.id },
          });
        }
      }

      if (data.contacts?.length) {
        for (const contact of data.contacts) {
          await tx.businessPartnerContact.create({
            data: { ...contact, businessPartnerId: partner.id },
          });
        }
      }

      if (data.territories?.length) {
        await tx.businessPartnerTerritory.createMany({
          data: data.territories.map((t) => ({
            businessPartnerId: partner.id,
            stateId: t.stateId,
            districtId: t.districtId,
            mandalId: t.mandalId,
            routeId: t.routeId,
            createdBy: data.createdBy,
          })),
        });
      }

      if (data.tagIds?.length) {
        await tx.businessPartnerTagMap.createMany({
          data: data.tagIds.map((tagId) => ({
            businessPartnerId: partner.id,
            tagId,
            createdBy: data.createdBy,
          })),
        });
      }

      if (data.salesmanUserIds?.length) {
        await tx.businessPartnerSalesman.createMany({
          data: data.salesmanUserIds.map((salesmanUserId) => ({
            businessPartnerId: partner.id,
            salesmanUserId,
            createdBy: data.createdBy,
          })),
        });
      }

      return tx.businessPartner.findUnique({
        where: { id: partner.id },
        include: PARTNER_INCLUDE,
      });
    });
  }

  findMany(filters: PartnerSearchFilters) {
    const where = this.buildWhere(filters);
    if (filters.filter === 'over_credit') {
      return this.findOverCreditLimit(filters);
    }
    return this.prisma.businessPartner.findMany({
      where,
      include: PARTNER_INCLUDE,
      skip: filters.skip,
      take: filters.take,
      orderBy: { displayName: 'asc' },
    });
  }

  count(filters: Omit<PartnerSearchFilters, 'skip' | 'take'>) {
    if (filters.filter === 'over_credit') {
      return this.countOverCreditLimit(filters.tenantId);
    }
    return this.prisma.businessPartner.count({ where: this.buildWhere(filters) });
  }

  private async findOverCreditLimit(filters: PartnerSearchFilters) {
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM crm.business_partners
      WHERE tenant_id = ${filters.tenantId}::uuid
        AND deleted_at IS NULL
        AND current_outstanding > credit_limit
      ORDER BY display_name ASC
      LIMIT ${filters.take} OFFSET ${filters.skip}
    `;
    if (!ids.length) return [];
    return this.prisma.businessPartner.findMany({
      where: { id: { in: ids.map((r) => r.id) } },
      include: PARTNER_INCLUDE,
    });
  }

  private countOverCreditLimit(tenantId: string) {
    return this.prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*)::bigint as count FROM crm.business_partners
      WHERE tenant_id = ${tenantId}::uuid
        AND deleted_at IS NULL
        AND current_outstanding > credit_limit
    `.then((r) => Number(r[0].count));
  }

  findById(id: string, tenantId: string) {
    return this.prisma.businessPartner.findFirst({
      where: { id, tenantId, ...this.notDeleted },
      include: PARTNER_INCLUDE,
    });
  }

  findDuplicate(
    tenantId: string,
    data: { mobile: string; gstin?: string; legalName: string },
    excludeId?: string,
  ) {
    const or: Prisma.BusinessPartnerWhereInput[] = [
      { mobile: data.mobile },
      { legalName: { equals: data.legalName, mode: 'insensitive' } },
    ];
    if (data.gstin) or.push({ gstin: data.gstin });

    return this.prisma.businessPartner.findFirst({
      where: {
        tenantId,
        ...this.notDeleted,
        ...(excludeId && { id: { not: excludeId } }),
        OR: or,
      },
    });
  }

  async existsCode(tenantId: string, code: string) {
    const row = await this.prisma.businessPartner.findFirst({
      where: { tenantId, code, deletedAt: null },
      select: { id: true },
    });
    return Boolean(row);
  }

  countByTenant(tenantId: string) {
    return this.prisma.businessPartner.count({ where: { tenantId, ...this.notDeleted } });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.businessPartner.update({
      where: { id },
      data: { ...data, updatedBy },
      include: PARTNER_INCLUDE,
    });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.businessPartner.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }

  replaceRoles(businessPartnerId: string, roles: PartnerRole[], createdBy?: string) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.businessPartnerRole.deleteMany({ where: { businessPartnerId } });
      if (roles.length) {
        await tx.businessPartnerRole.createMany({
          data: roles.map((role) => ({ businessPartnerId, role, createdBy })),
        });
      }
      return tx.businessPartner.findUnique({
        where: { id: businessPartnerId },
        include: PARTNER_INCLUDE,
      });
    });
  }

  assignSalesman(businessPartnerId: string, salesmanUserId: string, createdBy?: string) {
    return this.prisma.businessPartnerSalesman.upsert({
      where: {
        businessPartnerId_salesmanUserId: { businessPartnerId, salesmanUserId },
      },
      update: {},
      create: { businessPartnerId, salesmanUserId, createdBy },
    });
  }

  assignTags(businessPartnerId: string, tagIds: string[], createdBy?: string) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.businessPartnerTagMap.deleteMany({ where: { businessPartnerId } });
      if (tagIds.length) {
        await tx.businessPartnerTagMap.createMany({
          data: tagIds.map((tagId) => ({ businessPartnerId, tagId, createdBy })),
        });
      }
      return tx.businessPartner.findUnique({
        where: { id: businessPartnerId },
        include: PARTNER_INCLUDE,
      });
    });
  }

  addAddress(
    businessPartnerId: string,
    data: Omit<Prisma.BusinessPartnerAddressUncheckedCreateInput, 'businessPartnerId'>,
  ) {
    return this.prisma.businessPartnerAddress.create({
      data: { ...data, businessPartnerId },
    });
  }

  addContact(
    businessPartnerId: string,
    data: Omit<Prisma.BusinessPartnerContactUncheckedCreateInput, 'businessPartnerId'>,
  ) {
    return this.prisma.businessPartnerContact.create({
      data: { ...data, businessPartnerId },
    });
  }

  assignTerritory(data: {
    businessPartnerId: string;
    stateId: string;
    districtId?: string;
    mandalId?: string;
    routeId?: string;
    createdBy?: string;
  }) {
    return this.prisma.businessPartnerTerritory.create({ data });
  }
}
