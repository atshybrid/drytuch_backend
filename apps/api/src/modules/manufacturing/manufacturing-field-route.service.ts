import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import type {
  AssignFieldRouteDto,
  CreateFieldRouteDto,
  UpdateFieldRouteDto,
} from './dto/manufacturing-field-route.dto';

const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

function todayIstDayCode(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
  }).formatToParts(new Date());
  const short = parts.find((p) => p.type === 'weekday')?.value?.toUpperCase().slice(0, 3);
  const map: Record<string, string> = {
    SUN: 'SUN',
    MON: 'MON',
    TUE: 'TUE',
    WED: 'WED',
    THU: 'THU',
    FRI: 'FRI',
    SAT: 'SAT',
  };
  return map[short ?? ''] ?? DAY_CODES[new Date().getUTCDay()];
}

function scheduleMatchesToday(scheduleDays: string | null | undefined): boolean {
  if (!scheduleDays?.trim()) return true;
  const today = todayIstDayCode();
  const set = scheduleDays
    .split(',')
    .map((d) => d.trim().toUpperCase())
    .filter(Boolean);
  return set.includes(today);
}

@Injectable()
export class ManufacturingFieldRouteService {
  constructor(private readonly prisma: PrismaService) {}

  async listRoutes(tenantId: string) {
    const rows = await this.prisma.manufactureFieldRoute.findMany({
      where: { tenantId },
      include: {
        stops: { orderBy: { sortOrder: 'asc' }, include: { workSite: { select: { id: true, name: true, code: true } } } },
        assignments: {
          include: { employee: { select: { id: true, fullName: true, employeeCode: true } } },
        },
      },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
    return {
      routes: rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        legalEntityId: r.legalEntityId,
        description: r.description,
        isActive: r.isActive,
        stopCount: r.stops.length,
        stops: r.stops.map((s) => ({
          id: s.id,
          workSiteId: s.workSiteId,
          sortOrder: s.sortOrder,
          notes: s.notes,
          workSiteName: s.workSite.name,
          workSiteCode: s.workSite.code,
        })),
        assignments: r.assignments.map((a) => ({
          id: a.id,
          employeeId: a.employeeId,
          employeeName: a.employee.fullName,
          employeeCode: a.employee.employeeCode,
          scheduleDays: a.scheduleDays,
          activeFrom: a.activeFrom,
          activeTo: a.activeTo,
        })),
      })),
    };
  }

  async createRoute(tenantId: string, dto: CreateFieldRouteDto, userId?: string) {
    if (!dto.stops?.length) throw new BadRequestException('Add at least one shop stop on the route');
    const code = dto.code.trim().toUpperCase();
    const route = await this.prisma.$transaction(async (tx) => {
      const created = await tx.manufactureFieldRoute.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          legalEntityId: dto.legalEntityId ?? null,
          description: dto.description?.trim(),
          createdBy: userId,
        },
      });
      await tx.manufactureFieldRouteStop.createMany({
        data: dto.stops.map((s) => ({
          tenantId,
          routeId: created.id,
          workSiteId: s.workSiteId,
          sortOrder: s.sortOrder,
          notes: s.notes?.trim(),
        })),
      });
      return created;
    });
    return this.getRoute(tenantId, route.id);
  }

  async updateRoute(tenantId: string, id: string, dto: UpdateFieldRouteDto) {
    const existing = await this.prisma.manufactureFieldRoute.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Route not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.manufactureFieldRoute.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.description !== undefined && { description: dto.description?.trim() }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });
      if (dto.stops) {
        await tx.manufactureFieldRouteStop.deleteMany({ where: { tenantId, routeId: id } });
        if (dto.stops.length) {
          await tx.manufactureFieldRouteStop.createMany({
            data: dto.stops.map((s) => ({
              tenantId,
              routeId: id,
              workSiteId: s.workSiteId,
              sortOrder: s.sortOrder,
              notes: s.notes?.trim(),
            })),
          });
        }
      }
    });
    return this.getRoute(tenantId, id);
  }

  async getRoute(tenantId: string, id: string) {
    const r = await this.prisma.manufactureFieldRoute.findFirst({
      where: { id, tenantId },
      include: {
        stops: { orderBy: { sortOrder: 'asc' }, include: { workSite: true } },
        assignments: { include: { employee: { select: { id: true, fullName: true, employeeCode: true } } } },
      },
    });
    if (!r) throw new NotFoundException('Route not found');
    return { route: r };
  }

  async assignRoute(tenantId: string, routeId: string, dto: AssignFieldRouteDto, userId?: string) {
    const route = await this.prisma.manufactureFieldRoute.findFirst({ where: { id: routeId, tenantId } });
    if (!route) throw new NotFoundException('Route not found');
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: dto.employeeId, tenantId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const activeFrom = dto.activeFrom ? new Date(dto.activeFrom) : new Date();
    const activeTo = dto.activeTo ? new Date(dto.activeTo) : null;

    const row = await this.prisma.manufactureFieldRouteAssignment.upsert({
      where: {
        tenantId_routeId_employeeId: { tenantId, routeId, employeeId: dto.employeeId },
      },
      create: {
        tenantId,
        routeId,
        employeeId: dto.employeeId,
        activeFrom,
        activeTo,
        scheduleDays: dto.scheduleDays?.trim().toUpperCase() || null,
        isPrimary: dto.isPrimary ?? true,
        createdBy: userId,
      },
      update: {
        activeFrom,
        activeTo,
        scheduleDays: dto.scheduleDays?.trim().toUpperCase() || null,
        isPrimary: dto.isPrimary ?? true,
      },
    });
    return { assignment: row };
  }

  async myRouteToday(tenantId: string, userId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const assignments = await this.prisma.manufactureFieldRouteAssignment.findMany({
      where: {
        tenantId,
        employeeId: employee.id,
        OR: [{ activeTo: null }, { activeTo: { gte: today } }],
        route: { isActive: true },
      },
      include: {
        route: {
          include: {
            stops: {
              orderBy: { sortOrder: 'asc' },
              include: { workSite: true },
            },
          },
        },
      },
      orderBy: [{ isPrimary: 'desc' }, { activeFrom: 'desc' }],
    });

    const dueToday = assignments.filter((a) => scheduleMatchesToday(a.scheduleDays));
    const primary = dueToday[0];
    if (!primary) {
      return {
        route: null,
        message: 'No route scheduled for today — ask admin to assign a beat or check schedule days.',
        fallbackWorkSiteCount: await this.prisma.manufactureWorkSiteAssignment.count({
          where: { tenantId, employeeId: employee.id },
        }),
      };
    }

    const punches = await this.prisma.manufactureAttendancePunch.findMany({
      where: {
        tenantId,
        employeeId: employee.id,
        punchType: 'VISIT',
        punchedAt: { gte: today },
      },
      select: { workSiteId: true, punchedAt: true },
    });
    const visitedMap = new Map(
      punches.filter((p) => p.workSiteId).map((p) => [p.workSiteId!, p.punchedAt]),
    );

    const stops = primary.route.stops.map((s) => {
      const ws = s.workSite;
      return {
        stopId: s.id,
        sortOrder: s.sortOrder,
        workSiteId: ws.id,
        name: ws.name,
        code: ws.code,
        latitude: ws.latitude != null ? Number(ws.latitude) : null,
        longitude: ws.longitude != null ? Number(ws.longitude) : null,
        geofenceRadiusM: ws.geofenceRadiusM,
        address: ws.address,
        visitedAt: visitedMap.get(ws.id) ?? null,
      };
    });

    const visitedCount = stops.filter((s) => s.visitedAt).length;

    return {
      route: {
        id: primary.route.id,
        code: primary.route.code,
        name: primary.route.name,
        scheduleDays: primary.scheduleDays,
      },
      progress: { total: stops.length, visited: visitedCount },
      stops,
    };
  }
}
