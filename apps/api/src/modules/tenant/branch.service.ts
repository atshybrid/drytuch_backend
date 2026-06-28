import { Injectable, NotFoundException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { TenantRepository } from './repositories/tenant.repository';
import { CreateBranchDto, PaginationQueryDto } from './dto/tenant.dto';

@Injectable()
export class BranchService {
  constructor(private readonly tenantRepository: TenantRepository) {}

  async create(tenantId: string, dto: CreateBranchDto, createdBy?: string) {
    return this.tenantRepository.createBranch({ tenantId, ...dto, createdBy });
  }

  async findAll(tenantId: string, query: PaginationQueryDto, businessUnitId?: string) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.tenantRepository.findBranches(tenantId, skip, limit, businessUnitId),
      this.tenantRepository.countBranches(tenantId, businessUnitId),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(tenantId: string, id: string) {
    const branch = await this.tenantRepository.findBranchById(id, tenantId);
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async update(tenantId: string, id: string, dto: Partial<CreateBranchDto>, updatedBy?: string) {
    await this.findOne(tenantId, id);
    return this.tenantRepository.updateBranch(id, dto, updatedBy);
  }
}
