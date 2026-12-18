import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { stateCodeFromGstin } from '@gumasta/common';
import { TenantRepository } from './repositories/tenant.repository';
import { CreateLegalEntityDto, UpdateLegalEntityDto } from './dto/tenant.dto';

@Injectable()
export class LegalEntityService {
  constructor(private readonly tenantRepository: TenantRepository) {}

  async list(tenantId: string) {
    const entities = await this.tenantRepository.findLegalEntities(tenantId);
    return { legalEntities: entities };
  }

  async findOne(tenantId: string, id: string) {
    const entity = await this.tenantRepository.findLegalEntityById(id, tenantId);
    if (!entity) throw new NotFoundException('Legal entity not found');
    return entity;
  }

  async create(tenantId: string, dto: CreateLegalEntityDto) {
    const isGstRegistered = dto.isGstRegistered !== false;
    const gstin = isGstRegistered ? dto.gstin?.trim().toUpperCase() || null : null;
    const stateCode = dto.stateCode?.trim() || stateCodeFromGstin(gstin);

    if (gstin) {
      const entities = await this.tenantRepository.findLegalEntities(tenantId);
      const dup = entities.find((e) => e.gstin?.toUpperCase() === gstin);
      if (dup) {
        throw new ConflictException(
          `GSTIN already registered to ${dup.legalName}. If Save failed earlier, open that company on GST companies and use Complete setup — do not add the same GSTIN again.`,
        );
      }
    }

    if (dto.isPrimary) {
      await this.tenantRepository.clearPrimaryLegalEntity(tenantId);
    }

    const entity = await this.tenantRepository.createLegalEntity({
      tenantId,
      legalName: dto.legalName.trim(),
      gstin,
      pan: dto.pan?.trim().toUpperCase() || null,
      stateCode,
      address: dto.address?.trim() || null,
      city: dto.city?.trim() || null,
      district: dto.district?.trim() || null,
      state: dto.state?.trim() || null,
      pincode: dto.pincode?.trim() || null,
      isGstRegistered,
      isPrimary: dto.isPrimary ?? false,
    });

    return { legalEntity: entity };
  }

  async update(tenantId: string, id: string, dto: UpdateLegalEntityDto) {
    const existing = await this.findOne(tenantId, id);
    const isGstRegistered =
      dto.isGstRegistered !== undefined
        ? dto.isGstRegistered
        : (existing.isGstRegistered ?? Boolean(existing.gstin));

    const gstin = isGstRegistered
      ? (dto.gstin !== undefined ? dto.gstin?.trim().toUpperCase() || null : existing.gstin)
      : null;
    const stateCode =
      dto.stateCode !== undefined
        ? dto.stateCode?.trim() || stateCodeFromGstin(gstin)
        : existing.stateCode;

    if (gstin && gstin !== existing.gstin) {
      const entities = await this.tenantRepository.findLegalEntities(tenantId);
      const dup = entities.find((e) => e.id !== id && e.gstin?.toUpperCase() === gstin);
      if (dup) {
        throw new ConflictException(
          `GSTIN already registered to ${dup.legalName}. If Save failed earlier, open that company on GST companies and use Complete setup — do not add the same GSTIN again.`,
        );
      }
    }

    if (dto.isPrimary) {
      await this.tenantRepository.clearPrimaryLegalEntity(tenantId, id);
    }

    const entity = await this.tenantRepository.updateLegalEntity(id, {
      ...(dto.legalName !== undefined && { legalName: dto.legalName.trim() }),
      ...(dto.isGstRegistered !== undefined && { isGstRegistered }),
      ...(dto.gstin !== undefined || dto.isGstRegistered !== undefined ? { gstin } : {}),
      ...(dto.pan !== undefined && { pan: dto.pan?.trim().toUpperCase() || null }),
      ...(dto.stateCode !== undefined && { stateCode }),
      ...(dto.address !== undefined && { address: dto.address?.trim() || null }),
      ...(dto.city !== undefined && { city: dto.city?.trim() || null }),
      ...(dto.district !== undefined && { district: dto.district?.trim() || null }),
      ...(dto.state !== undefined && { state: dto.state?.trim() || null }),
      ...(dto.pincode !== undefined && { pincode: dto.pincode?.trim() || null }),
      ...(dto.isPrimary !== undefined && { isPrimary: dto.isPrimary }),
      ...(dto.status !== undefined && { status: dto.status }),
    });

    return { legalEntity: entity };
  }
}
