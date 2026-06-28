import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { HsnRepository } from './repositories/hsn.repository';
import { GstRepository } from '../gst/repositories/gst.repository';
import { CreateHsnCodeDto, UpdateHsnCodeDto } from './dto/hsn.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Injectable()
export class HsnService {
  constructor(
    private readonly hsnRepository: HsnRepository,
    private readonly gstRepository: GstRepository,
  ) {}

  async create(dto: CreateHsnCodeDto, createdBy?: string) {
    const existing = await this.hsnRepository.findByCode(dto.code);
    if (existing) throw new ConflictException('HSN code already exists');

    const gstRate = await this.gstRepository.findById(dto.gstRateId);
    if (!gstRate) throw new NotFoundException('GST rate not found');

    return this.hsnRepository.create({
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
      this.hsnRepository.findMany(skip, limit, query.search),
      this.hsnRepository.count(query.search),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const hsn = await this.hsnRepository.findById(id);
    if (!hsn) throw new NotFoundException('HSN code not found');
    return hsn;
  }

  async update(id: string, dto: UpdateHsnCodeDto, updatedBy?: string) {
    await this.findOne(id);
    if (dto.gstRateId) {
      const gstRate = await this.gstRepository.findById(dto.gstRateId);
      if (!gstRate) throw new NotFoundException('GST rate not found');
    }
    return this.hsnRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.hsnRepository.softDelete(id, updatedBy);
  }
}
