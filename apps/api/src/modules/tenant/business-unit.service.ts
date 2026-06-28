import { Injectable, NotFoundException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { TenantRepository } from './repositories/tenant.repository';
import { CreateBusinessUnitDto, PaginationQueryDto } from './dto/tenant.dto';

@Injectable()
export class BusinessUnitService {
  constructor(private readonly tenantRepository: TenantRepository) {}

  async create(tenantId: string, dto: CreateBusinessUnitDto, createdBy?: string) {
    return this.tenantRepository.createBusinessUnit({ tenantId, ...dto, createdBy });
  }

  async findAll(tenantId: string, query: PaginationQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.tenantRepository.findBusinessUnits(tenantId, skip, limit),
      this.tenantRepository.countBusinessUnits(tenantId),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(tenantId: string, id: string) {
    const unit = await this.tenantRepository.findBusinessUnitById(id, tenantId);
    if (!unit) throw new NotFoundException('Business unit not found');
    return unit;
  }

  async update(tenantId: string, id: string, dto: Partial<CreateBusinessUnitDto>, updatedBy?: string) {
    await this.findOne(tenantId, id);
    return this.tenantRepository.updateBusinessUnit(id, dto, updatedBy);
  }
}
