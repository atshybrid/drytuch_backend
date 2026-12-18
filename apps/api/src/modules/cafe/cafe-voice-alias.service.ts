import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CafeMenuItemAliasSource, CafeMenuItemAliasStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeAliasForSearch } from './cafe-voice-normalize.util';
import {
  CreateCafeMenuItemAliasDto,
  UpdateCafeMenuItemAliasDto,
} from './dto/cafe-voice-alias.dto';

@Injectable()
export class CafeVoiceAliasService {
  constructor(private readonly prisma: PrismaService) {}

  async listForMenuItem(tenantId: string, menuItemId: string) {
    await this.assertMenuItem(tenantId, menuItemId);
    return this.prisma.cafeMenuItemAlias.findMany({
      where: { tenantId, menuItemId },
      orderBy: [{ status: 'asc' }, { usageCount: 'desc' }, { alias: 'asc' }],
    });
  }

  async create(tenantId: string, menuItemId: string, dto: CreateCafeMenuItemAliasDto) {
    await this.assertMenuItem(tenantId, menuItemId);
    const alias = dto.alias.trim();
    if (!alias) throw new BadRequestException('Alias is required');
    const normalizedAlias = normalizeAliasForSearch(alias);
    if (!normalizedAlias) throw new BadRequestException('Alias is not usable after normalization');

    return this.prisma.cafeMenuItemAlias.create({
      data: {
        tenantId,
        menuItemId,
        alias,
        normalizedAlias,
        language: dto.language ?? 'te-en',
        source: CafeMenuItemAliasSource.MERCHANT_ADDED,
        status: CafeMenuItemAliasStatus.APPROVED,
      },
    });
  }

  async update(
    tenantId: string,
    menuItemId: string,
    aliasId: string,
    dto: UpdateCafeMenuItemAliasDto,
  ) {
    const row = await this.assertAlias(tenantId, menuItemId, aliasId);
    const data: Prisma.CafeMenuItemAliasUpdateInput = {};
    if (dto.alias !== undefined) {
      const alias = dto.alias.trim();
      if (!alias) throw new BadRequestException('Alias is required');
      data.alias = alias;
      data.normalizedAlias = normalizeAliasForSearch(alias);
    }
    if (dto.language !== undefined) data.language = dto.language;
    if (dto.status !== undefined) data.status = dto.status;
    return this.prisma.cafeMenuItemAlias.update({
      where: { id: row.id },
      data,
    });
  }

  async deactivate(tenantId: string, menuItemId: string, aliasId: string) {
    const row = await this.assertAlias(tenantId, menuItemId, aliasId);
    return this.prisma.cafeMenuItemAlias.update({
      where: { id: row.id },
      data: { status: CafeMenuItemAliasStatus.REJECTED },
    });
  }

  private async assertMenuItem(tenantId: string, menuItemId: string) {
    const item = await this.prisma.cafeMenuItem.findFirst({
      where: { id: menuItemId, tenantId, deletedAt: null },
    });
    if (!item) throw new NotFoundException('Menu item not found');
    return item;
  }

  private async assertAlias(tenantId: string, menuItemId: string, aliasId: string) {
    const row = await this.prisma.cafeMenuItemAlias.findFirst({
      where: { id: aliasId, tenantId, menuItemId },
    });
    if (!row) throw new NotFoundException('Alias not found');
    return row;
  }
}
