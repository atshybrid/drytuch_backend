import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { SacRepository } from './repositories/sac.repository';
import { GstRepository } from '../gst/repositories/gst.repository';
import { CreateSacCodeDto, UpdateSacCodeDto } from './dto/sac.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Injectable()
export class SacService {
  constructor(
    private readonly sacRepository: SacRepository,
    private readonly gstRepository: GstRepository,
  ) {}

  async create(dto: CreateSacCodeDto, createdBy?: string) {
    const existing = await this.sacRepository.findByCode(dto.code);
    if (existing) throw new ConflictException('SAC code already exists');

    const gstRate = await this.gstRepository.findById(dto.gstRateId);
    if (!gstRate) throw new NotFoundException('GST rate not found');

    return this.sacRepository.create({
      code: dto.code,
      description: dto.description,
      gstRateId: dto.gstRateId,
      isActive: dto.isActive ?? true,
      createdBy,
    });
  }

  async findAll(query: PaginationQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.sacRepository.findMany(skip, limit, query.search),
      this.sacRepository.count(query.search),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const sac = await this.sacRepository.findById(id);
    if (!sac) throw new NotFoundException('SAC code not found');
    return sac;
  }

  async update(id: string, dto: UpdateSacCodeDto, updatedBy?: string) {
    await this.findOne(id);
    if (dto.gstRateId) {
      const gstRate = await this.gstRepository.findById(dto.gstRateId);
      if (!gstRate) throw new NotFoundException('GST rate not found');
    }
    return this.sacRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.sacRepository.softDelete(id, updatedBy);
  }
}
