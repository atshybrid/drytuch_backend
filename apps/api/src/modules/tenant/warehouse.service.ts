import { Injectable, NotFoundException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { TenantRepository } from './repositories/tenant.repository';
import { CreateWarehouseDto, PaginationQueryDto } from './dto/tenant.dto';

@Injectable()
export class WarehouseService {
  constructor(private readonly tenantRepository: TenantRepository) {}

  async create(tenantId: string, dto: CreateWarehouseDto, createdBy?: string) {
    return this.tenantRepository.createWarehouse({ tenantId, ...dto, createdBy });
  }

  async findAll(tenantId: string, query: PaginationQueryDto, branchId?: string) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.tenantRepository.findWarehouses(tenantId, skip, limit, branchId),
      this.tenantRepository.countWarehouses(tenantId, branchId),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(tenantId: string, id: string) {
    const warehouse = await this.tenantRepository.findWarehouseById(id, tenantId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }

  async update(tenantId: string, id: string, dto: Partial<CreateWarehouseDto>, updatedBy?: string) {
    await this.findOne(tenantId, id);
    return this.tenantRepository.updateWarehouse(id, dto, updatedBy);
  }
}
