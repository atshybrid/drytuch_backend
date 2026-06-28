import { Injectable, NotFoundException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { TenantRepository } from './repositories/tenant.repository';
import { CreateTenantDto, UpdateTenantDto, PaginationQueryDto } from './dto/tenant.dto';

@Injectable()
export class TenantService {
  constructor(private readonly tenantRepository: TenantRepository) {}

  async create(dto: CreateTenantDto, createdBy?: string) {
    const { hasGst, ...data } = dto;
    if (!hasGst) {
      data.gstin = undefined;
    }
    const tenant = await this.tenantRepository.createTenant({ ...data, createdBy });
    return tenant;
  }

  async findAll(query: PaginationQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.tenantRepository.findTenants(skip, limit, query.search),
      this.tenantRepository.countTenants(query.search),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const tenant = await this.tenantRepository.findTenantById(id);
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async update(id: string, dto: UpdateTenantDto, updatedBy?: string) {
    await this.findOne(id);
    const { hasGst, ...data } = dto;
    if (hasGst === false) {
      data.gstin = undefined;
    }
    return this.tenantRepository.updateTenant(id, data, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.tenantRepository.softDeleteTenant(id, updatedBy);
  }
}
