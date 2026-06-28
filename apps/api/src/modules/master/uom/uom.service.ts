import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { UomRepository } from './repositories/uom.repository';
import { CreateUomDto, UpdateUomDto, CreateUomConversionDto } from './dto/uom.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Injectable()
export class UomService {
  constructor(private readonly uomRepository: UomRepository) {}

  async create(dto: CreateUomDto, createdBy?: string) {
    const code = dto.code.toUpperCase();
    const existing = await this.uomRepository.findByCode(code);
    if (existing) throw new ConflictException('UOM code already exists');

    return this.uomRepository.create({
      code,
      name: dto.name,
      symbol: dto.symbol,
      type: dto.type,
      isActive: dto.isActive ?? true,
      createdBy,
    });
  }

  async findAll(query: PaginationQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.uomRepository.findMany(skip, limit, query.search),
      this.uomRepository.count(query.search),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const uom = await this.uomRepository.findById(id);
    if (!uom) throw new NotFoundException('UOM not found');
    return uom;
  }

  async update(id: string, dto: UpdateUomDto, updatedBy?: string) {
    await this.findOne(id);
    return this.uomRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.uomRepository.softDelete(id, updatedBy);
  }

  async createConversion(dto: CreateUomConversionDto, createdBy?: string) {
    if (dto.fromUomId === dto.toUomId) {
      throw new BadRequestException('From and To UOM cannot be the same');
    }
    await this.findOne(dto.fromUomId);
    await this.findOne(dto.toUomId);
    return this.uomRepository.createConversion({ ...dto, createdBy });
  }

  async findConversions(uomId?: string) {
    if (uomId) {
      await this.findOne(uomId);
      return this.uomRepository.findConversions(uomId);
    }
    return this.uomRepository.findAllConversions();
  }
}
