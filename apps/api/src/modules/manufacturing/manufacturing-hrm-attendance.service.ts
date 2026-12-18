import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import {
  ManufactureAttendanceCorrectionStatus,
  ManufactureAttendanceFlagSeverity,
  ManufactureAttendancePunchSource,
  ManufactureAttendancePunchType,
  ManufactureAttendanceStatus,
  ManufactureFaceEnrollmentStatus,
  ManufactureWorkSiteType,
  Prisma,
} from '@gumasta/database';
import { AuditAction } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingHrmService } from './manufacturing-hrm.service';
import { ManufacturingBranchCounterService } from './manufacturing-branch-counter.service';
import {
  getHrmFaceProvider,
  resolveHrmFaceEnrollConsistencyThreshold,
} from './hrm-face-provider';
import { portraitMatchScoreFromUploadUrls } from './hrm-face-hash.util';
import { parseBranchProfile } from './manufacturing-branch-profile.util';
import {
  canManageFaceEnrollment,
  canReadFaceEnrollment,
} from './manufacturing-hrm-face-auth.util';
import { dbDateFromIstCalendar, istCalendarDate } from './manufacturing-date.util';

function istWorkDate(d = new Date()) {
  return istCalendarDate(d);
}

function istPeriodRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59+05:30`);
  return { start, end };
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Flag HR review when match is above punch minimum but still weak (see HRM_FACE_MATCH_THRESHOLD). */
const CONFIDENCE_REVIEW_THRESHOLD = 0.55;
const LIVENESS_REVIEW_THRESHOLD = 0.5;

@Injectable()
export class ManufacturingHrmAttendanceService {
  private readonly face: ReturnType<typeof getHrmFaceProvider>;
  private readonly uploadRoot: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly hrm: ManufacturingHrmService,
    private readonly branchCounter: ManufacturingBranchCounterService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.uploadRoot = config.get<string>('WORKSPACE_UPLOAD_DIR') || path.join(process.cwd(), 'uploads');
    this.face = getHrmFaceProvider(this.uploadRoot);
  }

  private async assertEnrollLivenessConsistency(photoUrl: string, additionalPhotoUrls?: string[]) {
    const extras = (additionalPhotoUrls ?? []).filter(Boolean);
    const all = [photoUrl, ...extras];
    if (all.length < 3) {
      throw new BadRequestException(
        'Enroll requires 3 face photos (centre, left, right). Update the app and try again.',
      );
    }
    const threshold = resolveHrmFaceEnrollConsistencyThreshold();
    for (let i = 1; i < all.length; i += 1) {
      const score = await portraitMatchScoreFromUploadUrls(this.uploadRoot, photoUrl, all[i]);
      if (score < threshold) {
        throw new BadRequestException(
          `Face photos do not match (${Math.round(score * 100)}%). Use the same person for all angles, good light, face in the circle — then try again.`,
        );
      }
    }
  }

  private async assertEmployee(tenantId: string, employeeId: string) {
    const e = await this.prisma.manufactureEmployee.findFirst({ where: { id: employeeId, tenantId } });
    if (!e) throw new NotFoundException('Employee not found');
    return e;
  }

  private async auditLog(
    tenantId: string,
    userId: string | undefined,
    action: AuditAction,
    entityType: string,
    entityId: string,
    newValues?: Record<string, unknown>,
    oldValues?: Record<string, unknown>,
  ) {
    await this.audit.log({
      tenantId,
      userId,
      action,
      entityType,
      entityId,
      newValues,
      oldValues,
    });
  }

  private async validateDevice(tenantId: string, employeeId: string, deviceKey?: string) {
    if (!deviceKey) return;
    const device = await this.prisma.manufactureEmployeeDevice.findFirst({
      where: { tenantId, deviceKey, revokedAt: null },
    });
    if (!device) throw new BadRequestException('Device not registered — bind device first');
    if (device.employeeId !== employeeId) {
      throw new BadRequestException('Device bound to another employee');
    }
    await this.prisma.manufactureEmployeeDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });
  }

  private async validateWorkSiteGeofence(
    tenantId: string,
    workSiteId: string | undefined,
    latitude?: number,
    longitude?: number,
  ) {
    if (!workSiteId || latitude == null || longitude == null) return;
    const site = await this.prisma.manufactureWorkSite.findFirst({
      where: { id: workSiteId, tenantId, isActive: true },
    });
    if (!site?.latitude || !site?.longitude || !site.geofenceRadiusM) return;
    const dist = haversineMeters(
      latitude,
      longitude,
      Number(site.latitude),
      Number(site.longitude),
    );
    if (dist > site.geofenceRadiusM) {
      throw new BadRequestException(
        `Outside work site geofence (${Math.round(dist)}m away, limit ${site.geofenceRadiusM}m)`,
      );
    }
  }

  private async validateRetailBranchGeofence(
    tenantId: string,
    retailBranchId: string,
    latitude?: number,
    longitude?: number,
  ) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { branchProfile: true, name: true },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    const profile = parseBranchProfile(branch.branchProfile);
    if (!profile.attendanceGeoEnabled) return;

    const lat = profile.attendanceLatitude;
    const lng = profile.attendanceLongitude;
    const radius = profile.attendanceGeofenceRadiusM ?? 100;
    if (lat == null || lng == null) {
      throw new BadRequestException(
        `Attendance location not configured for ${branch.name} — set GPS in branch attendance settings`,
      );
    }
    if (latitude == null || longitude == null) {
      throw new BadRequestException('Location required — enable GPS and try again');
    }
    const dist = haversineMeters(latitude, longitude, lat, lng);
    if (dist > radius) {
      throw new BadRequestException(
        `Outside branch attendance area (${Math.round(dist)}m away, limit ${radius}m)`,
      );
    }
  }

  private async flagAnomaly(
    tenantId: string,
    employeeId: string,
    punchId: string | null | undefined,
    flagType: string,
    message: string,
    severity: ManufactureAttendanceFlagSeverity,
    metadata: Record<string, unknown> = {},
  ) {
    return this.prisma.manufactureAttendanceFlag.create({
      data: {
        tenantId,
        employeeId,
        punchId: punchId ?? undefined,
        flagType,
        message,
        severity,
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
  }

  private async logRejectedFacePunch(
    tenantId: string,
    employeeId: string,
    details: {
      punchType: string;
      photoUrl?: string;
      reasonCode: string;
      message: string;
      confidenceScore?: number;
      livenessScore?: number;
      latitude?: number;
      longitude?: number;
      retailBranchId?: string;
    },
  ) {
    await this.flagAnomaly(
      tenantId,
      employeeId,
      null,
      'FACE_PUNCH_REJECTED',
      details.message,
      ManufactureAttendanceFlagSeverity.HIGH,
      {
        outcome: 'FAILED',
        reasonCode: details.reasonCode,
        photoUrl: details.photoUrl,
        punchType: details.punchType,
        confidenceScore: details.confidenceScore,
        livenessScore: details.livenessScore,
        latitude: details.latitude,
        longitude: details.longitude,
        retailBranchId: details.retailBranchId,
      },
    );
  }

  /** Only HR/manager-approved (ACTIVE) enrollments may be used for punch verification. */
  private async findEnrollmentForPunch(tenantId: string, employeeId: string) {
    return this.prisma.manufactureEmployeeFaceEnrollment.findFirst({
      where: { tenantId, employeeId, status: ManufactureFaceEnrollmentStatus.ACTIVE },
      orderBy: { enrolledAt: 'desc' },
    });
  }

  private mapPunchToAttendanceStatus(punchType: ManufactureAttendancePunchType) {
    if (punchType === 'CHECK_OUT') return ManufactureAttendanceStatus.PRESENT;
    if (punchType === 'VISIT') return ManufactureAttendanceStatus.ON_DUTY;
    return ManufactureAttendanceStatus.PRESENT;
  }

  async recordPunch(
    tenantId: string,
    dto: {
      employeeId: string;
      punchType: ManufactureAttendancePunchType;
      punchSource?: ManufactureAttendancePunchSource;
      latitude?: number;
      longitude?: number;
      accuracyM?: number;
      photoUrl?: string;
      deviceKey?: string;
      workSiteId?: string;
      partnerId?: string;
      visitNote?: string;
      clientEventId?: string;
      isOfflineSync?: boolean;
      skipFaceVerify?: boolean;
      punchedAt?: string;
      retailBranchId?: string;
    },
    createdBy?: string,
  ) {
    const employee = await this.assertEmployee(tenantId, dto.employeeId);
    await this.validateDevice(tenantId, dto.employeeId, dto.deviceKey);
    await this.validateWorkSiteGeofence(tenantId, dto.workSiteId, dto.latitude, dto.longitude);

    const isAdminManual = dto.punchSource === 'ADMIN' && !dto.photoUrl;
    let retailBranchId = dto.retailBranchId;
    if (!retailBranchId && !isAdminManual) {
      const staffLink = await this.prisma.manufactureRetailBranchStaff.findFirst({
        where: {
          tenantId,
          employeeId: dto.employeeId,
          approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
        },
        orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
        select: { retailBranchId: true },
      });
      retailBranchId = staffLink?.retailBranchId;
    }

    const visitAtWorkSite = dto.punchType === 'VISIT' && Boolean(dto.workSiteId);
    if (retailBranchId && !isAdminManual && !visitAtWorkSite) {
      await this.validateRetailBranchGeofence(
        tenantId,
        retailBranchId,
        dto.latitude,
        dto.longitude,
      );
    }

    if (retailBranchId && !isAdminManual) {
      const branch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: retailBranchId, tenantId },
        select: { branchProfile: true },
      });
      const profile = parseBranchProfile(branch?.branchProfile);
      if (profile.attendanceFaceRequired && !dto.photoUrl && !dto.skipFaceVerify) {
        throw new BadRequestException('Face photo required for attendance at this branch');
      }
    }

    if (dto.clientEventId) {
      const dup = await this.prisma.manufactureAttendancePunch.findFirst({
        where: { tenantId, clientEventId: dto.clientEventId },
      });
      if (dup) return { punch: dup, duplicate: true };
    }

    const punchedAt = dto.punchedAt ? new Date(dto.punchedAt) : new Date();
    const workDate = istWorkDate(punchedAt);
    const { start, end } = istPeriodRange(workDate, workDate);
    const todayPunches = await this.prisma.manufactureAttendancePunch.findMany({
      where: {
        tenantId,
        employeeId: dto.employeeId,
        punchedAt: { gte: start, lte: end },
        punchType: { in: ['CHECK_IN', 'CHECK_OUT'] },
      },
      orderBy: { punchedAt: 'asc' },
    });
    const checkIn = todayPunches.find((p) => p.punchType === 'CHECK_IN');
    const checkOut = [...todayPunches].reverse().find((p) => p.punchType === 'CHECK_OUT');

    if (dto.punchType === 'CHECK_IN') {
      if (checkIn && !checkOut) {
        throw new BadRequestException('Already checked in today — use check-out');
      }
      if (checkIn && checkOut) {
        throw new BadRequestException('Attendance already completed for today');
      }
    }
    if (dto.punchType === 'CHECK_OUT') {
      if (!checkIn) {
        throw new BadRequestException('Check in first before check-out');
      }
      if (checkOut) {
        throw new BadRequestException('Already checked out today');
      }
      const operatorUserId = createdBy ?? employee.userId ?? undefined;
      if (!isAdminManual) {
        const branchStaff = await this.prisma.manufactureRetailBranchStaff.findFirst({
          where: {
            tenantId,
            employeeId: dto.employeeId,
            approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
          },
          orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
          select: { retailBranchId: true },
        });
        const counterBranchId = retailBranchId ?? branchStaff?.retailBranchId;
        if (branchStaff && counterBranchId) {
          if (!operatorUserId) {
            throw new BadRequestException(
              'Your login is not linked to this employee profile. Ask HR to link mobile user before branch check-out.',
            );
          }
          await this.branchCounter.assertCanAttendanceCheckOut(
            tenantId,
            counterBranchId,
            operatorUserId,
          );
        } else if (retailBranchId && operatorUserId) {
          await this.branchCounter.assertCanAttendanceCheckOut(
            tenantId,
            retailBranchId,
            operatorUserId,
          );
        }
      }
    }

    let confidenceScore: number | undefined;
    let livenessScore: number | undefined;

    if (dto.photoUrl && !dto.skipFaceVerify) {
      const enrollment = await this.findEnrollmentForPunch(tenantId, dto.employeeId);
      if (enrollment) {
        const descriptor = enrollment.descriptorJson as number[] | null;
        let verify;
        try {
          verify = await this.face.verify(
            { photoUrl: enrollment.photoUrl, descriptorJson: descriptor },
            dto.photoUrl,
            employee.employeeCode,
          );
        } catch (e) {
          const msg =
            e instanceof Error
              ? e.message
              : 'Face verification failed — try again or send photo to HR';
          throw new BadRequestException(msg);
        }
        confidenceScore = verify.confidence;
        livenessScore = verify.liveness;
        if (!verify.match) {
          const msg = `Face did not match (${Math.round(verify.confidence * 100)}%). Use the same person as enrollment, good light, face in the circle — or re-enroll face photo.`;
          await this.logRejectedFacePunch(tenantId, dto.employeeId, {
            punchType: dto.punchType,
            photoUrl: dto.photoUrl,
            reasonCode: 'FACE_MISMATCH',
            message: msg,
            confidenceScore: verify.confidence,
            livenessScore: verify.liveness,
            latitude: dto.latitude,
            longitude: dto.longitude,
            retailBranchId,
          });
          throw new BadRequestException(msg);
        }
      } else if (!dto.skipFaceVerify) {
        const msg = 'Face not enrolled — enroll employee photo in HR first';
        if (dto.photoUrl) {
          await this.logRejectedFacePunch(tenantId, dto.employeeId, {
            punchType: dto.punchType,
            photoUrl: dto.photoUrl,
            reasonCode: 'FACE_NOT_ENROLLED',
            message: msg,
            latitude: dto.latitude,
            longitude: dto.longitude,
            retailBranchId,
          });
        }
        throw new BadRequestException(msg);
      }
    }

    const punch = await this.prisma.manufactureAttendancePunch.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        punchType: dto.punchType,
        punchSource: dto.punchSource ?? ManufactureAttendancePunchSource.MOBILE,
        punchedAt,
        latitude: dto.latitude,
        longitude: dto.longitude,
        accuracyM: dto.accuracyM,
        photoUrl: dto.photoUrl,
        deviceId: dto.deviceKey,
        workSiteId: dto.workSiteId,
        partnerId: dto.partnerId,
        visitNote: dto.visitNote?.trim(),
        clientEventId: dto.clientEventId,
        isOfflineSync: dto.isOfflineSync ?? false,
        confidenceScore,
        livenessScore,
        createdBy,
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        workSite: { select: { id: true, name: true, siteType: true } },
      },
    });

    let status: ManufactureAttendanceStatus = this.mapPunchToAttendanceStatus(dto.punchType);
    let checkInIso: string | undefined;
    let checkOutIso: string | undefined;
    if (dto.punchType === 'CHECK_IN') {
      checkInIso = punch.punchedAt.toISOString();
    } else if (dto.punchType === 'CHECK_OUT' && checkIn) {
      checkOutIso = punch.punchedAt.toISOString();
      checkInIso = checkIn.punchedAt.toISOString();
      const hoursWorked =
        (punch.punchedAt.getTime() - checkIn.punchedAt.getTime()) / 3_600_000;
      let halfH = 4;
      let fullH = 7;
      if (retailBranchId) {
        const branch = await this.prisma.manufactureRetailBranch.findFirst({
          where: { id: retailBranchId, tenantId },
          select: { branchProfile: true },
        });
        const profile = parseBranchProfile(branch?.branchProfile);
        if (profile.branchHalfDayHours != null) halfH = profile.branchHalfDayHours;
        if (profile.branchFullDayHours != null) fullH = profile.branchFullDayHours;
      }
      if (hoursWorked >= fullH) status = ManufactureAttendanceStatus.PRESENT;
      else if (hoursWorked >= halfH) status = ManufactureAttendanceStatus.HALF_DAY;
      else status = ManufactureAttendanceStatus.ABSENT;
    }

    await this.hrm.markAttendance(
      tenantId,
      {
        employeeId: dto.employeeId,
        workDate,
        status,
        checkIn: checkInIso,
        checkOut: checkOutIso,
        latitude: dto.latitude,
        longitude: dto.longitude,
        checkInPhotoUrl: dto.photoUrl,
        locationNote: dto.visitNote,
        notes: `Punch ${dto.punchType} via ${dto.punchSource ?? 'MOBILE'}`,
      },
      createdBy,
    );

    if (confidenceScore != null && confidenceScore < CONFIDENCE_REVIEW_THRESHOLD) {
      await this.flagAnomaly(
        tenantId,
        dto.employeeId,
        punch.id,
        'LOW_FACE_CONFIDENCE',
        `Face confidence ${confidenceScore.toFixed(2)} below threshold`,
        ManufactureAttendanceFlagSeverity.MEDIUM,
        { confidenceScore },
      );
    }
    if (livenessScore != null && livenessScore < LIVENESS_REVIEW_THRESHOLD) {
      await this.flagAnomaly(
        tenantId,
        dto.employeeId,
        punch.id,
        'LOW_LIVENESS',
        `Liveness score ${livenessScore.toFixed(2)} below threshold`,
        ManufactureAttendanceFlagSeverity.HIGH,
        { livenessScore },
      );
    }

    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureAttendancePunch', punch.id, {
      punchType: dto.punchType,
      employeeId: dto.employeeId,
      confidenceScore,
    });

    return {
      punch: {
        ...punch,
        latitude: punch.latitude != null ? Number(punch.latitude) : null,
        longitude: punch.longitude != null ? Number(punch.longitude) : null,
        confidenceScore: punch.confidenceScore != null ? Number(punch.confidenceScore) : null,
        livenessScore: punch.livenessScore != null ? Number(punch.livenessScore) : null,
      },
    };
  }

  async syncOfflinePunches(
    tenantId: string,
    punches: Array<{
      employeeId: string;
      punchType: ManufactureAttendancePunchType | string;
      punchSource?: ManufactureAttendancePunchSource | string;
      latitude?: number;
      longitude?: number;
      photoUrl?: string;
      deviceKey?: string;
      clientEventId?: string;
      punchedAt?: string;
      visitNote?: string;
      workSiteId?: string;
    }>,
    createdBy?: string,
  ) {
    const results = [];
    for (const p of punches) {
      const r = await this.recordPunch(
        tenantId,
        {
          ...p,
          punchType: p.punchType as ManufactureAttendancePunchType,
          isOfflineSync: true,
          punchSource: ManufactureAttendancePunchSource.MOBILE,
        },
        createdBy,
      );
      results.push(r);
    }
    return { synced: results.length, results };
  }

  /** Manager undo: remove mistaken same-day check-out so employee can punch out again later. */
  async voidBranchCheckout(
    tenantId: string,
    retailBranchId: string,
    dto: { employeeId: string; workDate?: string; reason?: string },
    reviewerId: string,
  ) {
    const workDate = dto.workDate?.trim() || istWorkDate();
    const onBranch = await this.prisma.manufactureRetailBranchStaff.findFirst({
      where: {
        tenantId,
        retailBranchId,
        employeeId: dto.employeeId,
        approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
      },
    });
    if (!onBranch) {
      throw new BadRequestException('Employee is not assigned to this branch');
    }
    await this.assertEmployee(tenantId, dto.employeeId);

    const { start, end } = istPeriodRange(workDate, workDate);
    const checkOutPunch = await this.prisma.manufactureAttendancePunch.findFirst({
      where: {
        tenantId,
        employeeId: dto.employeeId,
        punchedAt: { gte: start, lte: end },
        punchType: 'CHECK_OUT',
      },
      orderBy: { punchedAt: 'desc' },
    });
    if (!checkOutPunch) {
      throw new BadRequestException('No check-out recorded for this date');
    }

    const checkIn = await this.prisma.manufactureAttendancePunch.findFirst({
      where: {
        tenantId,
        employeeId: dto.employeeId,
        punchedAt: { gte: start, lte: end },
        punchType: 'CHECK_IN',
      },
      orderBy: { punchedAt: 'asc' },
    });
    if (!checkIn) {
      throw new BadRequestException('Check-in missing — cannot undo check-out');
    }

    await this.prisma.manufactureAttendancePunch.delete({ where: { id: checkOutPunch.id } });

    const workDateRow = dbDateFromIstCalendar(workDate);
    const note = dto.reason?.trim()
      ? `Check-out voided by manager: ${dto.reason.trim()}`
      : 'Check-out voided by manager';
    await this.prisma.manufactureEmployeeAttendance.upsert({
      where: { employeeId_workDate: { employeeId: dto.employeeId, workDate: workDateRow } },
      create: {
        tenantId,
        employeeId: dto.employeeId,
        workDate: workDateRow,
        status: ManufactureAttendanceStatus.PRESENT,
        checkIn: checkIn.punchedAt,
        checkOut: null,
        hoursWorked: null,
        notes: note,
        createdBy: reviewerId,
      },
      update: {
        status: ManufactureAttendanceStatus.PRESENT,
        checkIn: checkIn.punchedAt,
        checkOut: null,
        hoursWorked: null,
        notes: note,
      },
    });

    await this.auditLog(tenantId, reviewerId, AuditAction.DELETE, 'ManufactureAttendancePunch', checkOutPunch.id, {
      action: 'VOID_CHECKOUT',
      employeeId: dto.employeeId,
      workDate,
      retailBranchId,
    });

    return {
      ok: true,
      workDate,
      employeeId: dto.employeeId,
      nextPunch: 'CHECK_OUT' as const,
    };
  }

  async getRetailBranchAttendanceDesk(tenantId: string, retailBranchId: string, workDate: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      include: {
        staff: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                employeeCode: true,
                mobile: true,
                designation: true,
              },
            },
          },
          orderBy: [{ staffRole: 'asc' }, { assignedAt: 'asc' }],
        },
      },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const profile = parseBranchProfile(branch.branchProfile);
    const staff = branch.staff.filter((s) => s.approvalStatus === 'ACTIVE' || s.approvalStatus === 'PENDING_APPROVAL');
    const employeeIds = staff.map((s) => s.employeeId);

    const { start, end } = istPeriodRange(workDate, workDate);
    const [punches, leaveRows, faceRows] = await Promise.all([
      employeeIds.length
        ? this.prisma.manufactureAttendancePunch.findMany({
            where: { tenantId, employeeId: { in: employeeIds }, punchedAt: { gte: start, lte: end } },
            orderBy: { punchedAt: 'asc' },
          })
        : Promise.resolve([]),
      this.prisma.manufactureLeaveRequest.findMany({
        where: { tenantId, status: 'APPROVED' },
        select: { employeeId: true, fromDate: true, toDate: true },
      }),
      employeeIds.length
        ? this.prisma.manufactureEmployeeFaceEnrollment.findMany({
            where: {
              tenantId,
              employeeId: { in: employeeIds },
              status: { in: [ManufactureFaceEnrollmentStatus.ACTIVE, ManufactureFaceEnrollmentStatus.PENDING] },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
    ]);

    const faceByEmployee = new Map<string, string>();
    for (const f of faceRows) {
      if (!faceByEmployee.has(f.employeeId)) {
        faceByEmployee.set(f.employeeId, f.status);
      }
    }

    const onLeave = (employeeId: string) => {
      for (const r of leaveRows) {
        if (r.employeeId !== employeeId) continue;
        const from = r.fromDate?.toISOString().slice(0, 10) ?? '';
        const to = r.toDate?.toISOString().slice(0, 10) ?? '';
        if (from && to && workDate >= from && workDate <= to) return true;
      }
      return false;
    };

    const rows = staff.map((s) => {
      const emp = s.employee;
      const empPunches = punches.filter((p) => p.employeeId === s.employeeId);
      const checkIn = empPunches.find((p) => p.punchType === 'CHECK_IN');
      const checkOut = [...empPunches].reverse().find((p) => p.punchType === 'CHECK_OUT');
      let status: 'present' | 'absent' | 'leave' = 'absent';
      if (onLeave(s.employeeId)) status = 'leave';
      else if (checkIn) status = 'present';

      const faceStatus = faceByEmployee.get(s.employeeId) ?? 'NONE';

      let nextPunch: 'CHECK_IN' | 'CHECK_OUT' | 'DONE' = 'CHECK_IN';
      if (status === 'leave') nextPunch = 'DONE';
      else if (checkIn && !checkOut) nextPunch = 'CHECK_OUT';
      else if (checkIn && checkOut) nextPunch = 'DONE';
      else nextPunch = 'CHECK_IN';

      return {
        employeeId: s.employeeId,
        fullName: emp.fullName,
        employeeCode: emp.employeeCode,
        department: emp.designation ?? s.staffRole,
        staffRole: s.staffRole,
        mobile: emp.mobile,
        approvalStatus: s.approvalStatus,
        status,
        checkInAt: checkIn?.punchedAt?.toISOString() ?? null,
        checkOutAt: checkOut?.punchedAt?.toISOString() ?? null,
        faceStatus,
        punchReady: faceStatus === ManufactureFaceEnrollmentStatus.ACTIVE,
        nextPunch,
      };
    });

    const summary = {
      total: rows.length,
      present: rows.filter((r) => r.status === 'present').length,
      absent: rows.filter((r) => r.status === 'absent').length,
      onLeave: rows.filter((r) => r.status === 'leave').length,
    };

    return {
      workDate,
      branch: { id: branch.id, name: branch.name, code: branch.code },
      geo: {
        enabled: profile.attendanceGeoEnabled === true,
        latitude: profile.attendanceLatitude ?? null,
        longitude: profile.attendanceLongitude ?? null,
        radiusM: profile.attendanceGeofenceRadiusM ?? 100,
        faceRequired: profile.attendanceFaceRequired === true,
        quickPunch: profile.attendanceQuickPunch !== false,
        branchWorkEnd: profile.branchWorkEnd ?? '21:30',
      },
      summary,
      rows,
    };
  }

  async getRetailBranchAttendanceGeo(tenantId: string, retailBranchId: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { id: true, name: true, code: true, branchProfile: true },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    const profile = parseBranchProfile(branch.branchProfile);
    return {
      branch: { id: branch.id, name: branch.name, code: branch.code },
      geo: {
        enabled: profile.attendanceGeoEnabled === true,
        latitude: profile.attendanceLatitude ?? null,
        longitude: profile.attendanceLongitude ?? null,
        radiusM: profile.attendanceGeofenceRadiusM ?? 100,
        faceRequired: profile.attendanceFaceRequired === true,
        quickPunch: profile.attendanceQuickPunch !== false,
        branchWorkEnd: profile.branchWorkEnd ?? '21:30',
      },
    };
  }

  async listPunches(tenantId: string, from: string, to: string, employeeId?: string) {
    const { start, end } = istPeriodRange(from, to);
    const punches = await this.prisma.manufactureAttendancePunch.findMany({
      where: {
        tenantId,
        punchedAt: { gte: start, lte: end },
        ...(employeeId ? { employeeId } : {}),
      },
      orderBy: { punchedAt: 'desc' },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        workSite: { select: { id: true, name: true, siteType: true } },
      },
    });
    return {
      punches: punches.map((p) => ({
        ...p,
        latitude: p.latitude != null ? Number(p.latitude) : null,
        longitude: p.longitude != null ? Number(p.longitude) : null,
        confidenceScore: p.confidenceScore != null ? Number(p.confidenceScore) : null,
        livenessScore: p.livenessScore != null ? Number(p.livenessScore) : null,
        photoUrl: p.photoUrl ?? null,
      })),
    };
  }

  /** Unified face attendance audit: successful punches + rejected attempts (with selfie). */
  async listFaceAttendanceLog(
    tenantId: string,
    from: string,
    to: string,
    employeeId?: string,
  ) {
    const { start, end } = istPeriodRange(from, to);
    const [punches, failedFlags] = await Promise.all([
      this.prisma.manufactureAttendancePunch.findMany({
        where: {
          tenantId,
          punchedAt: { gte: start, lte: end },
          photoUrl: { not: null },
          ...(employeeId ? { employeeId } : {}),
        },
        orderBy: { punchedAt: 'desc' },
        include: {
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
      }),
      this.prisma.manufactureAttendanceFlag.findMany({
        where: {
          tenantId,
          flagType: 'FACE_PUNCH_REJECTED',
          createdAt: { gte: start, lte: end },
          ...(employeeId ? { employeeId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
      }),
    ]);

    type Row = {
      id: string;
      at: string;
      outcome: 'SUCCESS' | 'FAILED';
      punchType: string;
      reasonCode?: string;
      message?: string;
      photoUrl: string | null;
      confidenceScore: number | null;
      livenessScore: number | null;
      employee: { id: string; fullName: string; employeeCode: string };
      punchSource?: string;
    };

    const successRows: Row[] = punches.map((p) => ({
      id: p.id,
      at: p.punchedAt.toISOString(),
      outcome: 'SUCCESS' as const,
      punchType: p.punchType,
      photoUrl: p.photoUrl,
      confidenceScore: p.confidenceScore != null ? Number(p.confidenceScore) : null,
      livenessScore: p.livenessScore != null ? Number(p.livenessScore) : null,
      employee: {
        id: p.employee.id,
        fullName: p.employee.fullName,
        employeeCode: p.employee.employeeCode,
      },
      punchSource: p.punchSource,
    }));

    const failedRows: Row[] = failedFlags.map((f) => {
      const meta = (f.metadata ?? {}) as Record<string, unknown>;
      return {
        id: f.id,
        at: f.createdAt.toISOString(),
        outcome: 'FAILED' as const,
        punchType: String(meta.punchType ?? 'CHECK_IN'),
        reasonCode: String(meta.reasonCode ?? 'UNKNOWN'),
        message: f.message,
        photoUrl: meta.photoUrl != null ? String(meta.photoUrl) : null,
        confidenceScore:
          meta.confidenceScore != null ? Number(meta.confidenceScore) : null,
        livenessScore: meta.livenessScore != null ? Number(meta.livenessScore) : null,
        employee: {
          id: f.employee.id,
          fullName: f.employee.fullName,
          employeeCode: f.employee.employeeCode,
        },
      };
    });

    const entries = [...successRows, ...failedRows].sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
    );

    return {
      from,
      to,
      summary: {
        total: entries.length,
        success: successRows.length,
        failed: failedRows.length,
      },
      entries,
    };
  }

  async bindDevice(
    tenantId: string,
    dto: { employeeId: string; deviceKey: string; platform?: string; label?: string },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, dto.employeeId);
    const existing = await this.prisma.manufactureEmployeeDevice.findFirst({
      where: { tenantId, deviceKey: dto.deviceKey },
    });
    if (existing && !existing.revokedAt && existing.employeeId !== dto.employeeId) {
      throw new ConflictException('Device already bound to another employee');
    }
    if (existing?.revokedAt) {
      const device = await this.prisma.manufactureEmployeeDevice.update({
        where: { id: existing.id },
        data: {
          employeeId: dto.employeeId,
          platform: dto.platform,
          label: dto.label,
          revokedAt: null,
          boundAt: new Date(),
          lastSeenAt: new Date(),
          createdBy,
        },
      });
      await this.auditLog(tenantId, createdBy, AuditAction.UPDATE, 'ManufactureEmployeeDevice', device.id);
      return { device };
    }
    const device = await this.prisma.manufactureEmployeeDevice.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        deviceKey: dto.deviceKey,
        platform: dto.platform,
        label: dto.label,
        createdBy,
      },
    });
    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureEmployeeDevice', device.id);
    return { device };
  }

  async revokeDevice(tenantId: string, deviceId: string, userId?: string) {
    const device = await this.prisma.manufactureEmployeeDevice.findFirst({
      where: { id: deviceId, tenantId },
    });
    if (!device) throw new NotFoundException('Device not found');
    const updated = await this.prisma.manufactureEmployeeDevice.update({
      where: { id: deviceId },
      data: { revokedAt: new Date() },
    });
    await this.auditLog(tenantId, userId, AuditAction.UPDATE, 'ManufactureEmployeeDevice', deviceId, {
      revokedAt: updated.revokedAt,
    });
    return { device: updated };
  }

  async enrollFace(
    tenantId: string,
    employeeId: string,
    photoUrl: string,
    actor: { id: string; permissions?: string[]; additionalPhotoUrls?: string[] },
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const privileged = canManageFaceEnrollment(actor.permissions);
    const isSelf = Boolean(employee.userId && employee.userId === actor.id);
    if (!privileged && !isSelf) {
      throw new BadRequestException('Only HR/manager can enroll face for another employee');
    }

    if (isSelf && !privileged) {
      const blocking = await this.prisma.manufactureEmployeeFaceEnrollment.findFirst({
        where: {
          tenantId,
          employeeId,
          status: {
            in: [ManufactureFaceEnrollmentStatus.ACTIVE, ManufactureFaceEnrollmentStatus.PENDING],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { status: true },
      });
      if (blocking?.status === ManufactureFaceEnrollmentStatus.ACTIVE) {
        throw new BadRequestException(
          'Face is already enrolled. Ask branch manager or HR to re-enroll if your photo must change.',
        );
      }
      if (blocking?.status === ManufactureFaceEnrollmentStatus.PENDING) {
        throw new BadRequestException(
          'Face is waiting for approval. Do not submit again — contact branch manager or HR.',
        );
      }
    }

    if (isSelf && !privileged) {
      await this.assertEnrollLivenessConsistency(photoUrl, actor.additionalPhotoUrls);
    } else if ((actor.additionalPhotoUrls?.length ?? 0) > 0) {
      await this.assertEnrollLivenessConsistency(photoUrl, actor.additionalPhotoUrls);
    }

    const result = await this.face.enroll(photoUrl, employee.employeeCode);
    await this.prisma.manufactureEmployeeFaceEnrollment.updateMany({
      where: {
        tenantId,
        employeeId,
        status: { in: [ManufactureFaceEnrollmentStatus.ACTIVE, ManufactureFaceEnrollmentStatus.PENDING] },
      },
      data: { status: ManufactureFaceEnrollmentStatus.REVOKED, revokedAt: new Date() },
    });

    /** Staff self-enroll → pending HR/manager approval; manager enrolls others (or self) → active. */
    const status =
      isSelf && !privileged
        ? ManufactureFaceEnrollmentStatus.PENDING
        : ManufactureFaceEnrollmentStatus.ACTIVE;

    const enrollment = await this.prisma.manufactureEmployeeFaceEnrollment.create({
      data: {
        tenantId,
        employeeId,
        photoUrl,
        descriptorJson: result.descriptor ?? undefined,
        providerRef: result.providerRef,
        status,
        enrolledAt: status === ManufactureFaceEnrollmentStatus.ACTIVE ? new Date() : undefined,
        createdBy: actor.id,
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
    });
    await this.auditLog(tenantId, actor.id, AuditAction.CREATE, 'ManufactureEmployeeFaceEnrollment', enrollment.id, {
      status,
      isSelf,
      privileged,
    });
    return {
      enrollment,
      message:
        status === ManufactureFaceEnrollmentStatus.PENDING
          ? 'Face submitted — waiting for HR or branch manager approval before you can punch'
          : 'Face enrolled — attendance punching enabled',
    };
  }

  async getFaceEnrollment(
    tenantId: string,
    employeeId: string,
    actor?: { id?: string; permissions?: string[] },
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId },
      select: { userId: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const privileged = canReadFaceEnrollment(actor?.permissions);
    if (!privileged && actor?.id && employee.userId && employee.userId !== actor.id) {
      throw new BadRequestException('Cannot view another employee face enrollment');
    }

    const active = await this.prisma.manufactureEmployeeFaceEnrollment.findFirst({
      where: { tenantId, employeeId, status: ManufactureFaceEnrollmentStatus.ACTIVE },
      orderBy: { enrolledAt: 'desc' },
    });
    if (active) return { enrollment: active, punchReady: true };

    const pending = await this.prisma.manufactureEmployeeFaceEnrollment.findFirst({
      where: { tenantId, employeeId, status: ManufactureFaceEnrollmentStatus.PENDING },
      orderBy: { createdAt: 'desc' },
    });
    return { enrollment: pending ?? null, punchReady: false };
  }

  async listPendingFaceEnrollments(tenantId: string) {
    const rows = await this.prisma.manufactureEmployeeFaceEnrollment.findMany({
      where: { tenantId, status: ManufactureFaceEnrollmentStatus.PENDING },
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, mobile: true } },
      },
    });
    return { enrollments: rows };
  }

  async reviewFaceEnrollment(
    tenantId: string,
    enrollmentId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewerId: string,
  ) {
    const row = await this.prisma.manufactureEmployeeFaceEnrollment.findFirst({
      where: { id: enrollmentId, tenantId, status: ManufactureFaceEnrollmentStatus.PENDING },
    });
    if (!row) throw new NotFoundException('Pending face enrollment not found');

    if (decision === 'REJECTED') {
      const updated = await this.prisma.manufactureEmployeeFaceEnrollment.update({
        where: { id: enrollmentId },
        data: { status: ManufactureFaceEnrollmentStatus.REJECTED, revokedAt: new Date() },
      });
      await this.auditLog(tenantId, reviewerId, AuditAction.UPDATE, 'ManufactureEmployeeFaceEnrollment', enrollmentId, {
        decision: 'REJECTED',
      });
      return { enrollment: updated };
    }

    await this.prisma.manufactureEmployeeFaceEnrollment.updateMany({
      where: {
        tenantId,
        employeeId: row.employeeId,
        status: ManufactureFaceEnrollmentStatus.ACTIVE,
      },
      data: { status: ManufactureFaceEnrollmentStatus.REVOKED, revokedAt: new Date() },
    });

    const updated = await this.prisma.manufactureEmployeeFaceEnrollment.update({
      where: { id: enrollmentId },
      data: {
        status: ManufactureFaceEnrollmentStatus.ACTIVE,
        enrolledAt: new Date(),
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
    });
    await this.auditLog(tenantId, reviewerId, AuditAction.UPDATE, 'ManufactureEmployeeFaceEnrollment', enrollmentId, {
      decision: 'APPROVED',
    });
    return { enrollment: updated };
  }

  async requestCorrection(
    tenantId: string,
    dto: {
      employeeId: string;
      workDate: string;
      reason: string;
      proposedStatus?: string;
      proposedCheckIn?: string;
      proposedCheckOut?: string;
    },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, dto.employeeId);
    const correction = await this.prisma.manufactureAttendanceCorrection.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        workDate: new Date(`${dto.workDate}T00:00:00+05:30`),
        reason: dto.reason.trim(),
        proposedStatus: dto.proposedStatus,
        proposedCheckIn: dto.proposedCheckIn ? new Date(dto.proposedCheckIn) : undefined,
        proposedCheckOut: dto.proposedCheckOut ? new Date(dto.proposedCheckOut) : undefined,
        createdBy,
      },
    });
    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureAttendanceCorrection', correction.id);
    return { correction };
  }

  async reviewCorrection(
    tenantId: string,
    id: string,
    dto: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string },
    reviewerId: string,
  ) {
    const correction = await this.prisma.manufactureAttendanceCorrection.findFirst({
      where: { id, tenantId },
    });
    if (!correction) throw new NotFoundException('Correction not found');
    if (correction.status !== ManufactureAttendanceCorrectionStatus.PENDING) {
      throw new BadRequestException('Correction already reviewed');
    }
    const status =
      dto.status === 'APPROVED'
        ? ManufactureAttendanceCorrectionStatus.APPROVED
        : ManufactureAttendanceCorrectionStatus.REJECTED;

    const updated = await this.prisma.manufactureAttendanceCorrection.update({
      where: { id },
      data: {
        status,
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote?.trim(),
      },
    });

    if (status === ManufactureAttendanceCorrectionStatus.APPROVED) {
      const workDate = correction.workDate.toISOString().slice(0, 10);
      await this.hrm.markAttendance(
        tenantId,
        {
          employeeId: correction.employeeId,
          workDate,
          status: correction.proposedStatus ?? 'PRESENT',
          checkIn: correction.proposedCheckIn?.toISOString(),
          checkOut: correction.proposedCheckOut?.toISOString(),
          notes: `Correction approved: ${correction.reason}`,
        },
        reviewerId,
      );
    }

    await this.auditLog(tenantId, reviewerId, AuditAction.UPDATE, 'ManufactureAttendanceCorrection', id, {
      status: dto.status,
    });
    return { correction: updated };
  }

  async listCorrections(tenantId: string, status?: string) {
    const corrections = await this.prisma.manufactureAttendanceCorrection.findMany({
      where: {
        tenantId,
        ...(status ? { status: status as ManufactureAttendanceCorrectionStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: { employee: { select: { id: true, fullName: true, employeeCode: true } } },
    });
    return { corrections };
  }

  /** Staff fallback when face match fails — HR approves before attendance is applied. */
  async submitHrVerifyAttendanceRequest(
    tenantId: string,
    dto: {
      employeeId: string;
      punchType: ManufactureAttendancePunchType;
      photoUrl: string;
      latitude?: number;
      longitude?: number;
      accuracyM?: number;
      workSiteId?: string;
      visitNote?: string;
      punchedAt?: string;
      retailBranchId?: string;
    },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, dto.employeeId);
    if (!dto.photoUrl?.trim()) {
      throw new BadRequestException('Photo required for HR verification');
    }

    const open = await this.prisma.manufactureAttendanceFlag.findFirst({
      where: {
        tenantId,
        employeeId: dto.employeeId,
        reviewed: false,
        flagType: 'PUNCH_HR_VERIFY_PENDING',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (open) {
      throw new BadRequestException(
        'You already have attendance waiting for HR approval. Ask HR to review the pending request.',
      );
    }

    const visitAtWorkSite = dto.punchType === 'VISIT' && Boolean(dto.workSiteId);
    let retailBranchId = dto.retailBranchId;
    if (!retailBranchId && !visitAtWorkSite) {
      const staffLink = await this.prisma.manufactureRetailBranchStaff.findFirst({
        where: {
          tenantId,
          employeeId: dto.employeeId,
          approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
        },
        orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
        select: { retailBranchId: true },
      });
      retailBranchId = staffLink?.retailBranchId;
    }
    if (retailBranchId && !visitAtWorkSite) {
      await this.validateRetailBranchGeofence(
        tenantId,
        retailBranchId,
        dto.latitude,
        dto.longitude,
      );
    }
    await this.validateWorkSiteGeofence(tenantId, dto.workSiteId, dto.latitude, dto.longitude);

    const punchedAt = dto.punchedAt ? new Date(dto.punchedAt) : new Date();
    const label =
      dto.punchType === 'CHECK_OUT'
        ? 'check-out'
        : dto.punchType === 'VISIT'
          ? 'visit'
          : 'check-in';

    const flag = await this.flagAnomaly(
      tenantId,
      dto.employeeId,
      null,
      'PUNCH_HR_VERIFY_PENDING',
      `Mobile ${label} — face not matched; HR must verify photo`,
      ManufactureAttendanceFlagSeverity.HIGH,
      {
        outcome: 'PENDING',
        punchType: dto.punchType,
        photoUrl: dto.photoUrl,
        latitude: dto.latitude,
        longitude: dto.longitude,
        accuracyM: dto.accuracyM,
        workSiteId: dto.workSiteId,
        visitNote: dto.visitNote,
        retailBranchId,
        requestedPunchedAt: punchedAt.toISOString(),
        requestedBy: createdBy,
      },
    );

    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureAttendanceFlag', flag.id, {
      punchType: dto.punchType,
      hrVerify: true,
    });

    return {
      requestId: flag.id,
      message: 'Photo sent to HR. Attendance will apply after HR approves.',
    };
  }

  async reviewHrVerifyAttendanceFlag(
    tenantId: string,
    flagId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewerId: string,
    reviewNote?: string,
  ) {
    const flag = await this.prisma.manufactureAttendanceFlag.findFirst({
      where: { id: flagId, tenantId },
    });
    if (!flag) throw new NotFoundException('Flag not found');
    if (flag.flagType !== 'PUNCH_HR_VERIFY_PENDING') {
      throw new BadRequestException('Not an HR verify attendance request');
    }
    if (flag.reviewed) {
      throw new BadRequestException('This request was already reviewed');
    }

    const meta = (flag.metadata ?? {}) as Record<string, unknown>;
    if (decision === 'APPROVED') {
      const punchType = meta.punchType as ManufactureAttendancePunchType;
      if (!punchType) throw new BadRequestException('Invalid stored punch type');
      await this.recordPunch(
        tenantId,
        {
          employeeId: flag.employeeId,
          punchType,
          punchSource: ManufactureAttendancePunchSource.MOBILE,
          photoUrl: typeof meta.photoUrl === 'string' ? meta.photoUrl : undefined,
          latitude: typeof meta.latitude === 'number' ? meta.latitude : undefined,
          longitude: typeof meta.longitude === 'number' ? meta.longitude : undefined,
          accuracyM: typeof meta.accuracyM === 'number' ? meta.accuracyM : undefined,
          workSiteId: typeof meta.workSiteId === 'string' ? meta.workSiteId : undefined,
          visitNote: typeof meta.visitNote === 'string' ? meta.visitNote : undefined,
          retailBranchId: typeof meta.retailBranchId === 'string' ? meta.retailBranchId : undefined,
          punchedAt:
            typeof meta.requestedPunchedAt === 'string' ? meta.requestedPunchedAt : undefined,
          skipFaceVerify: true,
        },
        reviewerId,
      );
    }

    const updated = await this.prisma.manufactureAttendanceFlag.update({
      where: { id: flagId },
      data: {
        reviewed: true,
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        metadata: {
          ...meta,
          outcome: decision,
          reviewNote: reviewNote?.trim() || undefined,
          reviewedDecision: decision,
        } as Prisma.InputJsonValue,
        message:
          decision === 'APPROVED'
            ? 'HR approved attendance from mobile photo'
            : 'HR rejected attendance photo request',
      },
    });
    await this.auditLog(tenantId, reviewerId, AuditAction.UPDATE, 'ManufactureAttendanceFlag', flagId, {
      decision,
    });
    return { flag: updated };
  }

  async listFlags(tenantId: string, reviewed?: boolean) {
    const flags = await this.prisma.manufactureAttendanceFlag.findMany({
      where: {
        tenantId,
        ...(reviewed !== undefined ? { reviewed } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        punch: { select: { id: true, punchType: true, punchedAt: true } },
      },
    });
    return { flags };
  }

  async reviewFlag(tenantId: string, id: string, reviewerId: string) {
    const flag = await this.prisma.manufactureAttendanceFlag.findFirst({ where: { id, tenantId } });
    if (!flag) throw new NotFoundException('Flag not found');
    const updated = await this.prisma.manufactureAttendanceFlag.update({
      where: { id },
      data: { reviewed: true, reviewedBy: reviewerId, reviewedAt: new Date() },
    });
    await this.auditLog(tenantId, reviewerId, AuditAction.UPDATE, 'ManufactureAttendanceFlag', id);
    return { flag: updated };
  }

  // ─── Work sites ───────────────────────────────────────────────────────────

  async listWorkSites(tenantId: string, activeOnly = true) {
    const today = istWorkDate(new Date());
    const dayStart = new Date(`${today}T00:00:00+05:30`);
    const sites = await this.prisma.manufactureWorkSite.findMany({
      where: { tenantId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: { name: 'asc' },
      include: {
        assignments: {
          where: {
            OR: [{ toDate: null }, { toDate: { gte: dayStart } }],
          },
          include: {
            employee: { select: { id: true, fullName: true, employeeCode: true } },
          },
          orderBy: [{ isPrimary: 'desc' }, { fromDate: 'desc' }],
        },
      },
    });
    const partnerIds = [
      ...new Set(sites.map((s) => s.businessPartnerId).filter((id): id is string => Boolean(id))),
    ];
    const partners = partnerIds.length
      ? await this.prisma.businessPartner.findMany({
          where: { tenantId, id: { in: partnerIds }, deletedAt: null },
          select: { id: true, code: true, displayName: true },
        })
      : [];
    const partnerById = new Map(partners.map((p) => [p.id, p]));

    return {
      sites: sites.map((s) => ({
        ...s,
        latitude: s.latitude != null ? Number(s.latitude) : null,
        longitude: s.longitude != null ? Number(s.longitude) : null,
        businessPartner: s.businessPartnerId
          ? partnerById.get(s.businessPartnerId) ?? null
          : null,
        assignedEmployees: s.assignments.map((a) => ({
          employeeId: a.employeeId,
          fullName: a.employee.fullName,
          employeeCode: a.employee.employeeCode,
          isPrimary: a.isPrimary,
          fromDate: a.fromDate.toISOString().slice(0, 10),
        })),
      })),
    };
  }

  async listMyWorkSites(tenantId: string, userId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      select: { id: true },
    });
    if (!employee) throw new NotFoundException('No employee profile linked to your login');

    const today = istWorkDate(new Date());
    const dayStart = new Date(`${today}T00:00:00+05:30`);

    const assignments = await this.prisma.manufactureWorkSiteAssignment.findMany({
      where: {
        tenantId,
        employeeId: employee.id,
        OR: [{ toDate: null }, { toDate: { gte: dayStart } }],
        workSite: { isActive: true },
      },
      orderBy: [{ isPrimary: 'desc' }, { fromDate: 'desc' }],
      include: {
        workSite: true,
      },
    });

    const seen = new Set<string>();
    const sites = assignments
      .map((a) => a.workSite)
      .filter((s) => {
        if (seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
      })
      .map((s) => ({
        ...s,
        latitude: s.latitude != null ? Number(s.latitude) : null,
        longitude: s.longitude != null ? Number(s.longitude) : null,
      }));

    return { sites, employeeId: employee.id };
  }

  async createWorkSite(
    tenantId: string,
    dto: {
      businessPartnerId?: string;
      code: string;
      name: string;
      siteType: string;
      latitude?: number;
      longitude?: number;
      geofenceRadiusM?: number;
      address?: string;
      activeFrom?: string;
      activeTo?: string;
    },
    createdBy?: string,
  ) {
    let code = dto.code.trim().toUpperCase();
    let name = dto.name.trim();
    let latitude = dto.latitude;
    let longitude = dto.longitude;
    let address = dto.address?.trim();
    let businessPartnerId: string | undefined = dto.businessPartnerId;

    if (businessPartnerId) {
      const partner = await this.prisma.businessPartner.findFirst({
        where: { id: businessPartnerId, tenantId, deletedAt: null },
        include: {
          addresses: { where: { deletedAt: null }, orderBy: { isDefault: 'desc' }, take: 1 },
        },
      });
      if (!partner) throw new BadRequestException('Dealer / distributor not found');
      if (!code) code = partner.code.trim().toUpperCase().slice(0, 30);
      if (!name) name = partner.displayName.trim().slice(0, 150);
      const addr = partner.addresses[0];
      if (addr) {
        if (!address) {
          address = [addr.addressLine1, addr.city, addr.district, addr.pincode]
            .filter(Boolean)
            .join(', ')
            .slice(0, 300);
        }
        if (latitude == null && addr.latitude != null) latitude = Number(addr.latitude);
        if (longitude == null && addr.longitude != null) longitude = Number(addr.longitude);
      }
    }

    if (!code || !name) {
      throw new BadRequestException('Shop code and name are required (or pick a dealer / distributor)');
    }

    const site = await this.prisma.manufactureWorkSite.create({
      data: {
        tenantId,
        businessPartnerId: businessPartnerId ?? null,
        code,
        name,
        siteType: dto.siteType as ManufactureWorkSiteType,
        latitude,
        longitude,
        geofenceRadiusM: dto.geofenceRadiusM,
        address,
        activeFrom: dto.activeFrom ? new Date(`${dto.activeFrom}T00:00:00+05:30`) : undefined,
        activeTo: dto.activeTo ? new Date(`${dto.activeTo}T00:00:00+05:30`) : undefined,
      },
    });
    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureWorkSite', site.id);
    return { site };
  }

  async updateWorkSite(
    tenantId: string,
    workSiteId: string,
    dto: {
      businessPartnerId?: string | null;
      code?: string;
      name?: string;
      siteType?: string;
      latitude?: number | null;
      longitude?: number | null;
      geofenceRadiusM?: number | null;
      address?: string | null;
      activeFrom?: string | null;
      activeTo?: string | null;
      isActive?: boolean;
    },
    updatedBy?: string,
  ) {
    const existing = await this.prisma.manufactureWorkSite.findFirst({
      where: { id: workSiteId, tenantId },
    });
    if (!existing) throw new NotFoundException('Work site not found');

    let businessPartnerId = existing.businessPartnerId;
    if (dto.businessPartnerId !== undefined) {
      if (dto.businessPartnerId === null || dto.businessPartnerId === '') {
        businessPartnerId = null;
      } else {
        const partner = await this.prisma.businessPartner.findFirst({
          where: { id: dto.businessPartnerId, tenantId, deletedAt: null },
        });
        if (!partner) throw new BadRequestException('Dealer / distributor not found');
        businessPartnerId = partner.id;
      }
    }

    let code = dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code;
    let name = dto.name !== undefined ? dto.name.trim() : existing.name;
    if (!code || !name) {
      throw new BadRequestException('Shop code and name are required');
    }

    if (code !== existing.code) {
      const clash = await this.prisma.manufactureWorkSite.findFirst({
        where: { tenantId, code, id: { not: workSiteId } },
      });
      if (clash) throw new BadRequestException('Another shop already uses this code');
    }

    const site = await this.prisma.manufactureWorkSite.update({
      where: { id: workSiteId },
      data: {
        businessPartnerId,
        code,
        name,
        ...(dto.siteType !== undefined
          ? { siteType: dto.siteType as ManufactureWorkSiteType }
          : {}),
        ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
        ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
        ...(dto.geofenceRadiusM !== undefined ? { geofenceRadiusM: dto.geofenceRadiusM } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.activeFrom !== undefined
          ? {
              activeFrom: dto.activeFrom
                ? new Date(`${dto.activeFrom}T00:00:00+05:30`)
                : null,
            }
          : {}),
        ...(dto.activeTo !== undefined
          ? {
              activeTo: dto.activeTo ? new Date(`${dto.activeTo}T00:00:00+05:30`) : null,
            }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.auditLog(tenantId, updatedBy, AuditAction.UPDATE, 'ManufactureWorkSite', site.id);
    return { site };
  }

  async retireWorkSite(tenantId: string, workSiteId: string, updatedBy?: string) {
    const existing = await this.prisma.manufactureWorkSite.findFirst({
      where: { id: workSiteId, tenantId },
    });
    if (!existing) throw new NotFoundException('Work site not found');
    if (!existing.isActive) return { site: existing };

    const site = await this.prisma.manufactureWorkSite.update({
      where: { id: workSiteId },
      data: { isActive: false },
    });
    await this.auditLog(tenantId, updatedBy, AuditAction.UPDATE, 'ManufactureWorkSite', site.id);
    return { site };
  }

  async assignWorkSite(
    tenantId: string,
    workSiteId: string,
    dto: { employeeId: string; fromDate: string; toDate?: string; isPrimary?: boolean },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, dto.employeeId);
    const site = await this.prisma.manufactureWorkSite.findFirst({ where: { id: workSiteId, tenantId } });
    if (!site) throw new NotFoundException('Work site not found');
    const assignment = await this.prisma.manufactureWorkSiteAssignment.create({
      data: {
        tenantId,
        workSiteId,
        employeeId: dto.employeeId,
        fromDate: new Date(`${dto.fromDate}T00:00:00+05:30`),
        toDate: dto.toDate ? new Date(`${dto.toDate}T00:00:00+05:30`) : undefined,
        isPrimary: dto.isPrimary ?? false,
      },
    });
    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureWorkSiteAssignment', assignment.id);
    return { assignment };
  }

  // ─── Rosters ──────────────────────────────────────────────────────────────

  async listRosters(tenantId: string, from: string, to: string, employeeId?: string) {
    const { start, end } = istPeriodRange(from, to);
    const rosters = await this.prisma.manufactureShiftRosterAssignment.findMany({
      where: {
        tenantId,
        workDate: { gte: start, lte: end },
        ...(employeeId ? { employeeId } : {}),
      },
      orderBy: [{ workDate: 'asc' }, { employeeId: 'asc' }],
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        shift: { select: { id: true, name: true, startTime: true, endTime: true } },
        workSite: { select: { id: true, name: true, siteType: true } },
      },
    });
    return { rosters };
  }

  async upsertRoster(
    tenantId: string,
    dto: {
      employeeId: string;
      shiftId: string;
      workDate: string;
      workSiteId?: string;
      notes?: string;
    },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, dto.employeeId);
    const workDate = new Date(`${dto.workDate}T00:00:00+05:30`);
    const roster = await this.prisma.manufactureShiftRosterAssignment.upsert({
      where: { employeeId_workDate: { employeeId: dto.employeeId, workDate } },
      create: {
        tenantId,
        employeeId: dto.employeeId,
        shiftId: dto.shiftId,
        workSiteId: dto.workSiteId,
        workDate,
        notes: dto.notes?.trim(),
        createdBy,
      },
      update: {
        shiftId: dto.shiftId,
        workSiteId: dto.workSiteId,
        notes: dto.notes?.trim(),
      },
      include: {
        employee: { select: { id: true, fullName: true } },
        shift: { select: { id: true, name: true } },
        workSite: { select: { id: true, name: true } },
      },
    });
    await this.auditLog(tenantId, createdBy, AuditAction.CREATE, 'ManufactureShiftRosterAssignment', roster.id);
    return { roster };
  }
}
