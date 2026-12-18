import { Injectable, NotFoundException } from '@nestjs/common';
import { CafeWageType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CafeStaffDto, CafeStaffAttendanceDto } from './dto/cafe.dto';

function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

@Injectable()
export class CafeStaffService {
  constructor(private readonly prisma: PrismaService) {}

  async listStaff(tenantId: string) {
    const staff = await this.prisma.cafeStaff.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
    });
    return { staff };
  }

  async createStaff(tenantId: string, dto: CafeStaffDto) {
    const staff = await this.prisma.cafeStaff.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        mobile: dto.mobile?.trim(),
        role: dto.role ?? 'CASHIER',
        wageType: dto.wageType ?? CafeWageType.MONTHLY,
        baseSalary: dto.baseSalary,
        dailyWage: dto.dailyWage,
      },
    });
    return { staff };
  }

  async updateStaff(tenantId: string, id: string, dto: Partial<CafeStaffDto>) {
    const existing = await this.prisma.cafeStaff.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Staff not found');
    const staff = await this.prisma.cafeStaff.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.mobile != null ? { mobile: dto.mobile.trim() } : {}),
        ...(dto.role != null ? { role: dto.role } : {}),
        ...(dto.wageType != null ? { wageType: dto.wageType } : {}),
        ...(dto.baseSalary != null ? { baseSalary: dto.baseSalary } : {}),
        ...(dto.dailyWage != null ? { dailyWage: dto.dailyWage } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });
    return { staff };
  }

  async todayAttendance(tenantId: string) {
    const today = todayIstDate();
    const staff = await this.prisma.cafeStaff.findMany({
      where: { tenantId, isActive: true },
      include: {
        attendance: {
          where: { workDate: new Date(today) },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
    });
    return {
      date: today,
      staff: staff.map((s) => ({
        ...s,
        attendance: s.attendance[0] ?? null,
      })),
    };
  }

  async markAttendance(tenantId: string, dto: CafeStaffAttendanceDto) {
    const staff = await this.prisma.cafeStaff.findFirst({
      where: { id: dto.staffId, tenantId, isActive: true },
    });
    if (!staff) throw new NotFoundException('Staff not found');

    const workDate = new Date(dto.date ?? todayIstDate());
    const now = new Date();
    const attendance = await this.prisma.cafeStaffAttendance.upsert({
      where: { staffId_workDate: { staffId: staff.id, workDate } },
      create: {
        tenantId,
        staffId: staff.id,
        workDate,
        checkIn: dto.checkOut ? undefined : dto.checkIn ? new Date(dto.checkIn) : now,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
        notes: dto.notes,
      },
      update: {
        ...(dto.checkOut
          ? { checkOut: new Date(dto.checkOut) }
          : { checkIn: dto.checkIn ? new Date(dto.checkIn) : now }),
        ...(dto.notes != null ? { notes: dto.notes } : {}),
      },
    });
    return { attendance };
  }
}
