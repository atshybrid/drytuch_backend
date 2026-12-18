import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CafeStockMovementType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CafeRawMaterialDto,
  CafeStockMovementDto,
} from './dto/cafe.dto';

@Injectable()
export class CafeInventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listMaterials(tenantId: string, includeInactive = false) {
    const materials = await this.prisma.cafeRawMaterial.findMany({
      where: { tenantId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: { name: 'asc' },
    });
    const lowStock = materials.filter(
      (m) => Number(m.currentStock) <= Number(m.reorderLevel),
    ).length;
    return { materials, lowStock };
  }

  async createMaterial(tenantId: string, dto: CafeRawMaterialDto) {
    const material = await this.prisma.cafeRawMaterial.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        unit: dto.unit.trim(),
        reorderLevel: dto.reorderLevel ?? 0,
        currentStock: dto.openingStock ?? 0,
      },
    });
    if (dto.openingStock && dto.openingStock > 0) {
      await this.prisma.cafeStockMovement.create({
        data: {
          tenantId,
          materialId: material.id,
          movementType: CafeStockMovementType.OPENING,
          quantity: dto.openingStock,
          movementDate: new Date(),
          notes: 'Opening stock',
        },
      });
    }
    return { material };
  }

  async updateMaterial(tenantId: string, id: string, dto: Partial<CafeRawMaterialDto>) {
    const existing = await this.prisma.cafeRawMaterial.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Material not found');
    const material = await this.prisma.cafeRawMaterial.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.unit != null ? { unit: dto.unit.trim() } : {}),
        ...(dto.reorderLevel != null ? { reorderLevel: dto.reorderLevel } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });
    return { material };
  }

  async recordMovement(tenantId: string, dto: CafeStockMovementDto) {
    const material = await this.prisma.cafeRawMaterial.findFirst({
      where: { id: dto.materialId, tenantId, isActive: true },
    });
    if (!material) throw new NotFoundException('Material not found');

    const qty = Number(dto.quantity);
    if (qty <= 0) throw new BadRequestException('Quantity must be positive');

    let delta = Math.abs(qty);
    if (dto.movementType === CafeStockMovementType.CONSUMPTION) {
      delta = -delta;
    }

    const newStock = Number(material.currentStock) + delta;
    if (newStock < 0) throw new BadRequestException('Insufficient stock');

    const movement = await this.prisma.cafeStockMovement.create({
      data: {
        tenantId,
        materialId: material.id,
        movementType: dto.movementType,
        quantity: Math.abs(qty),
        unitCost: dto.unitCost,
        notes: dto.notes,
        movementDate: dto.movementDate ? new Date(dto.movementDate) : new Date(),
      },
    });

    await this.prisma.cafeRawMaterial.update({
      where: { id: material.id },
      data: { currentStock: newStock },
    });

    return { movement, currentStock: newStock };
  }

  async listMovements(tenantId: string, materialId?: string, consumptionOnly = false) {
    const movements = await this.prisma.cafeStockMovement.findMany({
      where: {
        tenantId,
        ...(materialId ? { materialId } : {}),
        ...(consumptionOnly ? { movementType: CafeStockMovementType.CONSUMPTION } : {}),
      },
      include: { material: { select: { name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { movements };
  }
}
