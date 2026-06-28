import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@gumasta/database';
import { parsePagination } from '@gumasta/common';
import { TenantContext } from '@gumasta/types';
import { BusinessPartnerRepository } from './repositories/business-partner.repository';
import {
  CreateBusinessPartnerDto,
  UpdateBusinessPartnerDto,
  PartnerSearchQueryDto,
  AssignRolesDto,
  UpdateCreditDto,
  AssignSalesmanDto,
  AssignTagsDto,
  PartnerAddressDto,
  PartnerContactDto,
  PartnerTerritoryDto,
} from './dto/business-partner.dto';

type PartnerWithRelations = NonNullable<
  Awaited<ReturnType<BusinessPartnerRepository['findById']>>
>;

@Injectable()
export class BusinessPartnerService {
  constructor(private readonly partnerRepository: BusinessPartnerRepository) {}

  async create(ctx: TenantContext, dto: CreateBusinessPartnerDto, createdBy?: string) {
    const duplicate = await this.partnerRepository.findDuplicate(ctx.tenantId, {
      mobile: dto.mobile,
      gstin: dto.gstin,
      legalName: dto.legalName,
    });
    if (duplicate) {
      throw new ConflictException(
        'A business partner with the same mobile, GSTIN, or legal name already exists',
      );
    }

    const code = dto.code ?? (await this.generateCode(ctx.tenantId, dto.displayName));

    const partner = await this.partnerRepository.createWithRelations({
      partner: {
        tenantId: ctx.tenantId,
        businessUnitId: ctx.businessUnitId,
        branchId: ctx.branchId,
        code: code.toUpperCase(),
        legalName: dto.legalName,
        displayName: dto.displayName,
        mobile: dto.mobile,
        alternateMobile: dto.alternateMobile,
        email: dto.email,
        website: dto.website,
        gstin: dto.gstin,
        pan: dto.pan,
        registrationType: dto.registrationType,
        businessType: dto.businessType,
        customerClass: dto.customerClass,
        customerStatus: dto.customerStatus,
        creditLimit: dto.creditLimit ?? 0,
        paymentTermsDays: dto.paymentTermsDays ?? 0,
        remarks: dto.remarks,
        customProfile: dto.customProfile as Prisma.InputJsonValue | undefined,
        createdBy,
      },
      roles: dto.roles,
      addresses: dto.addresses,
      contacts: dto.contacts,
      territories: dto.territories,
      tagIds: dto.tagIds,
      salesmanUserIds: dto.salesmanUserIds,
      createdBy,
    });

    return this.formatPartner(partner!);
  }

  async findAll(ctx: TenantContext, query: PartnerSearchQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const role = query.type ?? query.role;
    const filters = {
      tenantId: ctx.tenantId,
      search: query.search,
      role,
      filter: query.filter,
      routeId: query.routeId,
      tagId: query.tagId,
      customerStatus: query.customerStatus,
      customerClass: query.customerClass,
      skip,
      take: limit,
    };
    const [data, total] = await Promise.all([
      this.partnerRepository.findMany(filters),
      this.partnerRepository.count(filters),
    ]);
    return {
      data: query.picker
        ? data.map((p) => this.formatPicker(p))
        : data.map((p) => this.formatPartner(p)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async search(ctx: TenantContext, query: PartnerSearchQueryDto) {
    return this.findAll(ctx, query);
  }

  async findOne(ctx: TenantContext, id: string) {
    const partner = await this.partnerRepository.findById(id, ctx.tenantId);
    if (!partner) throw new NotFoundException('Business partner not found');
    return this.formatPartner(partner);
  }

  async update(ctx: TenantContext, id: string, dto: UpdateBusinessPartnerDto, updatedBy?: string) {
    const existing = await this.findOne(ctx, id);

    if (dto.mobile || dto.gstin || dto.legalName) {
      const duplicate = await this.partnerRepository.findDuplicate(
        ctx.tenantId,
        {
          mobile: dto.mobile ?? existing.mobile,
          gstin: dto.gstin ?? existing.gstin ?? undefined,
          legalName: dto.legalName ?? existing.legalName,
        },
        id,
      );
      if (duplicate) {
        throw new ConflictException('Duplicate partner found for mobile, GSTIN, or legal name');
      }
    }

    const { customProfile, ...rest } = dto;
    const updated = await this.partnerRepository.update(
      id,
      {
        ...rest,
        ...(customProfile !== undefined && {
          customProfile: customProfile as Prisma.InputJsonValue,
        }),
      },
      updatedBy,
    );
    return this.formatPartner(updated);
  }

  async remove(ctx: TenantContext, id: string, updatedBy?: string) {
    await this.findOne(ctx, id);
    await this.partnerRepository.softDelete(id, updatedBy);
    return { message: 'Business partner deleted successfully' };
  }

  async assignRoles(ctx: TenantContext, id: string, dto: AssignRolesDto, createdBy?: string) {
    await this.findOne(ctx, id);
    if (!dto.roles.length) throw new BadRequestException('At least one role is required');
    const updated = await this.partnerRepository.replaceRoles(id, dto.roles, createdBy);
    return this.formatPartner(updated!);
  }

  async updateCredit(ctx: TenantContext, id: string, dto: UpdateCreditDto, updatedBy?: string) {
    await this.findOne(ctx, id);
    const updated = await this.partnerRepository.update(
      id,
      { creditLimit: dto.creditLimit },
      updatedBy,
    );
    return this.formatPartner(updated);
  }

  async assignSalesman(
    ctx: TenantContext,
    id: string,
    dto: AssignSalesmanDto,
    createdBy?: string,
  ) {
    await this.findOne(ctx, id);
    await this.partnerRepository.assignSalesman(id, dto.salesmanUserId, createdBy);
    return this.findOne(ctx, id);
  }

  async assignTags(ctx: TenantContext, id: string, dto: AssignTagsDto, createdBy?: string) {
    await this.findOne(ctx, id);
    const updated = await this.partnerRepository.assignTags(id, dto.tagIds, createdBy);
    return this.formatPartner(updated!);
  }

  async addAddress(ctx: TenantContext, id: string, dto: PartnerAddressDto) {
    await this.findOne(ctx, id);
    return this.partnerRepository.addAddress(id, dto);
  }

  async addContact(ctx: TenantContext, id: string, dto: PartnerContactDto) {
    await this.findOne(ctx, id);
    return this.partnerRepository.addContact(id, dto);
  }

  async assignTerritory(
    ctx: TenantContext,
    id: string,
    dto: PartnerTerritoryDto,
    createdBy?: string,
  ) {
    await this.findOne(ctx, id);
    return this.partnerRepository.assignTerritory({
      businessPartnerId: id,
      ...dto,
      createdBy,
    });
  }

  private async generateCode(tenantId: string, displayName: string): Promise<string> {
    const prefix =
      displayName
        .replace(/[^a-zA-Z0-9]/g, '')
        .substring(0, 6)
        .toUpperCase() || 'BP';
    const count = await this.partnerRepository.countByTenant(tenantId);
    return `${prefix}-${String(count + 1).padStart(4, '0')}`;
  }

  private formatPicker(partner: PartnerWithRelations) {
    const routeTerritory = partner.territories.find((t) => t.route);
    return {
      id: partner.id,
      name: partner.displayName,
      mobile: partner.mobile,
      routeName: routeTerritory?.route?.name ?? null,
    };
  }

  private formatPartner(partner: PartnerWithRelations) {
    const creditLimit = Number(partner.creditLimit);
    const currentOutstanding = Number(partner.currentOutstanding);
    return {
      ...partner,
      creditLimit,
      currentOutstanding,
      availableCredit: Math.max(0, creditLimit - currentOutstanding),
      isOverCreditLimit: currentOutstanding > creditLimit,
      roles: partner.roles.map((r) => r.role),
      tags: partner.tagMaps.map((m) => m.tag),
    };
  }
}
