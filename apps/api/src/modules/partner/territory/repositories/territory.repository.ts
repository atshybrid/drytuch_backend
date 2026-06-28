import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class TerritoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  createState(data: { code: string; name: string }) {
    return this.prisma.state.create({ data: { ...data, isActive: true } });
  }

  findStates(search?: string) {
    return this.prisma.state.findMany({
      where: {
        isActive: true,
        ...(search && { name: { contains: search, mode: 'insensitive' } }),
      },
      orderBy: { name: 'asc' },
    });
  }

  findStateById(id: string) {
    return this.prisma.state.findFirst({ where: { id, isActive: true } });
  }

  createDistrict(data: { stateId: string; code: string; name: string }) {
    return this.prisma.district.create({ data: { ...data, isActive: true } });
  }

  findDistricts(stateId?: string, search?: string) {
    return this.prisma.district.findMany({
      where: {
        isActive: true,
        ...(stateId && { stateId }),
        ...(search && { name: { contains: search, mode: 'insensitive' } }),
      },
      include: { state: true },
      orderBy: { name: 'asc' },
    });
  }

  findDistrictById(id: string) {
    return this.prisma.district.findFirst({
      where: { id, isActive: true },
      include: { state: true },
    });
  }

  createMandal(data: { districtId: string; code: string; name: string }) {
    return this.prisma.mandal.create({ data: { ...data, isActive: true } });
  }

  findMandals(districtId?: string, search?: string) {
    return this.prisma.mandal.findMany({
      where: {
        isActive: true,
        ...(districtId && { districtId }),
        ...(search && { name: { contains: search, mode: 'insensitive' } }),
      },
      include: { district: { include: { state: true } } },
      orderBy: { name: 'asc' },
    });
  }

  findMandalById(id: string) {
    return this.prisma.mandal.findFirst({
      where: { id, isActive: true },
      include: { district: { include: { state: true } } },
    });
  }
}
