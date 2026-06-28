import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext } from '@gumasta/types';
import { RouteRepository } from './repositories/route.repository';
import { TerritoryRepository } from '../territory/repositories/territory.repository';
import { CreateRouteDto, UpdateRouteDto, RouteQueryDto } from './dto/route.dto';

@Injectable()
export class RouteService {
  constructor(
    private readonly routeRepository: RouteRepository,
    private readonly territoryRepository: TerritoryRepository,
  ) {}

  async create(ctx: TenantContext, dto: CreateRouteDto, createdBy?: string) {
    const state = await this.territoryRepository.findStateById(dto.stateId);
    if (!state) throw new NotFoundException('State not found');
    const district = await this.territoryRepository.findDistrictById(dto.districtId);
    if (!district) throw new NotFoundException('District not found');
    if (dto.mandalId) {
      const mandal = await this.territoryRepository.findMandalById(dto.mandalId);
      if (!mandal) throw new NotFoundException('Mandal not found');
    }

    return this.routeRepository.create({
      tenantId: ctx.tenantId,
      code: dto.code.toUpperCase(),
      name: dto.name,
      stateId: dto.stateId,
      districtId: dto.districtId,
      mandalId: dto.mandalId,
      assignedSalesmanId: dto.assignedSalesmanId,
      isActive: dto.isActive ?? true,
      createdBy,
    });
  }

  findAll(ctx: TenantContext, query: RouteQueryDto) {
    return this.routeRepository.findMany(ctx.tenantId, query.search, query.districtId);
  }

  async findOne(ctx: TenantContext, id: string) {
    const route = await this.routeRepository.findById(id, ctx.tenantId);
    if (!route) throw new NotFoundException('Route not found');
    return route;
  }

  async update(ctx: TenantContext, id: string, dto: UpdateRouteDto, updatedBy?: string) {
    await this.findOne(ctx, id);
    return this.routeRepository.update(id, dto, updatedBy);
  }

  async remove(ctx: TenantContext, id: string, updatedBy?: string) {
    await this.findOne(ctx, id);
    return this.routeRepository.softDelete(id, updatedBy);
  }
}
