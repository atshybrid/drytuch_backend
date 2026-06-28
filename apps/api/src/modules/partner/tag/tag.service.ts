import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { TenantContext } from '@gumasta/types';
import { TagRepository } from './repositories/tag.repository';
import { CreateTagDto } from './dto/tag.dto';

@Injectable()
export class TagService {
  constructor(private readonly tagRepository: TagRepository) {}

  async create(ctx: TenantContext, dto: CreateTagDto, createdBy?: string) {
    try {
      return await this.tagRepository.create({
        tenantId: ctx.tenantId,
        name: dto.name,
        createdBy,
      });
    } catch {
      throw new ConflictException('Tag already exists for this tenant');
    }
  }

  findAll(ctx: TenantContext) {
    return this.tagRepository.findMany(ctx.tenantId);
  }

  async remove(ctx: TenantContext, id: string) {
    const tag = await this.tagRepository.findById(id, ctx.tenantId);
    if (!tag) throw new NotFoundException('Tag not found');
    return this.tagRepository.softDelete(id);
  }
}
