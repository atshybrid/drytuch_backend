import { Injectable, NotFoundException } from '@nestjs/common';
import { TerritoryRepository } from './repositories/territory.repository';
import {
  CreateStateDto,
  CreateDistrictDto,
  CreateMandalDto,
  TerritoryQueryDto,
} from './dto/territory.dto';

@Injectable()
export class TerritoryService {
  constructor(private readonly territoryRepository: TerritoryRepository) {}

  createState(dto: CreateStateDto) {
    return this.territoryRepository.createState({
      code: dto.code.toUpperCase(),
      name: dto.name,
    });
  }

  findStates(query: TerritoryQueryDto) {
    return this.territoryRepository.findStates(query.search);
  }

  async createDistrict(dto: CreateDistrictDto) {
    const state = await this.territoryRepository.findStateById(dto.stateId);
    if (!state) throw new NotFoundException('State not found');
    return this.territoryRepository.createDistrict({
      stateId: dto.stateId,
      code: dto.code.toUpperCase(),
      name: dto.name,
    });
  }

  findDistricts(query: TerritoryQueryDto) {
    return this.territoryRepository.findDistricts(query.stateId, query.search);
  }

  async createMandal(dto: CreateMandalDto) {
    const district = await this.territoryRepository.findDistrictById(dto.districtId);
    if (!district) throw new NotFoundException('District not found');
    return this.territoryRepository.createMandal({
      districtId: dto.districtId,
      code: dto.code.toUpperCase(),
      name: dto.name,
    });
  }

  findMandals(query: TerritoryQueryDto) {
    return this.territoryRepository.findMandals(query.districtId, query.search);
  }
}
