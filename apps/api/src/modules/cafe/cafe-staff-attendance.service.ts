import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CafeFaceEnrollmentStatus, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '@gumasta/types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CafeUploadService } from './cafe-upload.service';
import { CafeCashService } from './cafe-cash.service';
import { cosineSimilarity, hashFromBuffer } from '../manufacturing/hrm-face-hash.util';
import { readMulterFileBuffer } from './cafe-multer.util';

const FACE_MATCH_THRESHOLD = 0.72;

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

function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

type StaffFaceRow = {
  photoUrl: string | null;
  faceDescriptorJson: unknown;
  faceEnrollmentStatus: CafeFaceEnrollmentStatus;
};

function effectiveFaceStatus(staff: StaffFaceRow): CafeFaceEnrollmentStatus {
  if (
    staff.faceEnrollmentStatus === CafeFaceEnrollmentStatus.NONE &&
    staff.photoUrl &&
    staff.faceDescriptorJson
  ) {
    return CafeFaceEnrollmentStatus.APPROVED;
  }
  return staff.faceEnrollmentStatus;
}

function facePunchReady(staff: StaffFaceRow): boolean {
  return (
    effectiveFaceStatus(staff) === CafeFaceEnrollmentStatus.APPROVED &&
    Boolean(staff.photoUrl && staff.faceDescriptorJson)
  );
}

@Injectable()
export class CafeStaffAttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: CafeUploadService,
    private readonly cash: CafeCashService,
  ) {}

  private async resolveStaffForUser(tenantId: string, user: AuthenticatedUser) {
    const login = await this.prisma.user.findFirst({
      where: { id: user.id, tenantId },
      select: { mobile: true },
    });
    const mobile = login?.mobile?.replace(/\D/g, '').slice(-10);
    if (!mobile) {
      throw new BadRequestException('Your login has no mobile — link staff roster mobile first');
    }
    const staff = await this.prisma.cafeStaff.findFirst({
      where: { tenantId, mobile, isActive: true },
    });
    if (!staff) {
      throw new NotFoundException('No active staff record for your mobile — ask manager to add you in Staff roster');
    }
    return staff;
  }

  private validateGeofence(
    settings: {
      attendanceGeoEnabled: boolean;
      attendanceLatitude: Prisma.Decimal | null;
      attendanceLongitude: Prisma.Decimal | null;
      attendanceGeofenceRadiusM: number | null;
    },
    latitude?: number,
    longitude?: number,
  ) {
    if (!settings.attendanceGeoEnabled) return;
    if (latitude == null || longitude == null) {
      throw new BadRequestException('Location required — enable GPS for attendance');
    }
    const lat = settings.attendanceLatitude != null ? Number(settings.attendanceLatitude) : null;
    const lng = settings.attendanceLongitude != null ? Number(settings.attendanceLongitude) : null;
    const radius = settings.attendanceGeofenceRadiusM ?? 100;
    if (lat == null || lng == null) {
      throw new BadRequestException('Manager has not set cafe location for attendance yet');
    }
    const dist = haversineMeters(latitude, longitude, lat, lng);
    if (dist > radius) {
      throw new BadRequestException(
        `Outside cafe area (${Math.round(dist)}m away, limit ${radius}m)`,
      );
    }
  }

  async selfContext(tenantId: string, user: AuthenticatedUser) {
    const staff = await this.resolveStaffForUser(tenantId, user);
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    const workDate = new Date(todayIstDate());
    const attendance = await this.prisma.cafeStaffAttendance.findUnique({
      where: { staffId_workDate: { staffId: staff.id, workDate } },
    });
    const faceStatus = effectiveFaceStatus(staff);
    return {
      staff: {
        id: staff.id,
        name: staff.name,
        photoUrl: staff.photoUrl,
        pendingPhotoUrl: staff.facePendingPhotoUrl,
        faceEnrollmentStatus: faceStatus,
        hasFaceEnrollment: facePunchReady(staff),
        facePendingApproval: faceStatus === CafeFaceEnrollmentStatus.PENDING,
        faceRejected: faceStatus === CafeFaceEnrollmentStatus.REJECTED,
      },
      attendance: attendance
        ? {
            checkIn: attendance.checkIn?.toISOString() ?? null,
            checkOut: attendance.checkOut?.toISOString() ?? null,
          }
        : null,
      geo: {
        enabled: settings?.attendanceGeoEnabled ?? false,
        latitude: settings?.attendanceLatitude != null ? Number(settings.attendanceLatitude) : null,
        longitude: settings?.attendanceLongitude != null ? Number(settings.attendanceLongitude) : null,
        radiusM: settings?.attendanceGeofenceRadiusM ?? 100,
      },
    };
  }

  private async submitFaceEnrollment(
    tenantId: string,
    staffId: string,
    file: Express.Multer.File,
    publicBase: string,
  ) {
    const staff = await this.prisma.cafeStaff.findFirst({ where: { id: staffId, tenantId } });
    if (!staff) throw new NotFoundException('Staff not found');
    const buffer = await readMulterFileBuffer(file);
    const { url } = await this.uploads.saveStaffPhoto(tenantId, staffId, file, publicBase);
    const descriptor = await hashFromBuffer(buffer);
    const updated = await this.prisma.cafeStaff.update({
      where: { id: staffId },
      data: {
        facePendingPhotoUrl: url,
        facePendingDescriptorJson: descriptor,
        faceEnrollmentStatus: CafeFaceEnrollmentStatus.PENDING,
        faceSubmittedAt: new Date(),
        faceReviewedAt: null,
        faceReviewedByUserId: null,
      },
    });
    return {
      staff: updated,
      photoUrl: url,
      status: CafeFaceEnrollmentStatus.PENDING,
      message: 'Face photo submitted — cafe admin must approve before check-in works.',
    };
  }

  async enrollStaffPhoto(
    tenantId: string,
    staffId: string,
    file: Express.Multer.File,
    publicBase: string,
  ) {
    return this.submitFaceEnrollment(tenantId, staffId, file, publicBase);
  }

  async submitSelfFaceEnrollment(
    tenantId: string,
    user: AuthenticatedUser,
    file: Express.Multer.File,
    publicBase: string,
  ) {
    const staff = await this.resolveStaffForUser(tenantId, user);
    return this.submitFaceEnrollment(tenantId, staff.id, file, publicBase);
  }

  async listPendingFaceEnrollments(tenantId: string) {
    const rows = await this.prisma.cafeStaff.findMany({
      where: {
        tenantId,
        isActive: true,
        faceEnrollmentStatus: CafeFaceEnrollmentStatus.PENDING,
        facePendingPhotoUrl: { not: null },
      },
      orderBy: [{ faceSubmittedAt: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        mobile: true,
        role: true,
        facePendingPhotoUrl: true,
        faceSubmittedAt: true,
        photoUrl: true,
      },
    });
    return {
      enrollments: rows.map((r) => ({
        staffId: r.id,
        name: r.name,
        mobile: r.mobile,
        role: r.role,
        photoUrl: r.facePendingPhotoUrl,
        previousPhotoUrl: r.photoUrl,
        submittedAt: r.faceSubmittedAt?.toISOString() ?? null,
      })),
      count: rows.length,
    };
  }

  async reviewFaceEnrollment(
    tenantId: string,
    staffId: string,
    reviewerUserId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) {
    const staff = await this.prisma.cafeStaff.findFirst({ where: { id: staffId, tenantId } });
    if (!staff) throw new NotFoundException('Staff not found');
    if (staff.faceEnrollmentStatus !== CafeFaceEnrollmentStatus.PENDING) {
      throw new BadRequestException('No pending face enrollment for this employee');
    }
    if (!staff.facePendingPhotoUrl || !staff.facePendingDescriptorJson) {
      throw new BadRequestException('Pending face data missing — ask employee to submit again');
    }

    const now = new Date();
    if (decision === 'APPROVED') {
      const updated = await this.prisma.cafeStaff.update({
        where: { id: staffId },
        data: {
          photoUrl: staff.facePendingPhotoUrl,
          faceDescriptorJson: staff.facePendingDescriptorJson,
          faceEnrollmentStatus: CafeFaceEnrollmentStatus.APPROVED,
          facePendingPhotoUrl: null,
          facePendingDescriptorJson: Prisma.DbNull,
          faceReviewedAt: now,
          faceReviewedByUserId: reviewerUserId,
        },
      });
      return { staff: updated, decision: 'APPROVED' as const };
    }

    if (decision !== 'REJECTED') {
      throw new BadRequestException('decision must be APPROVED or REJECTED');
    }

    const updated = await this.prisma.cafeStaff.update({
      where: { id: staffId },
      data: {
        faceEnrollmentStatus: CafeFaceEnrollmentStatus.REJECTED,
        facePendingPhotoUrl: null,
        facePendingDescriptorJson: Prisma.DbNull,
        faceReviewedAt: now,
        faceReviewedByUserId: reviewerUserId,
      },
    });
    return { staff: updated, decision: 'REJECTED' as const };
  }

  async selfPunch(
    tenantId: string,
    user: AuthenticatedUser,
    punchType: 'CHECK_IN' | 'CHECK_OUT',
    file: Express.Multer.File,
    publicBase: string,
    latitude?: number,
    longitude?: number,
  ) {
    const staff = await this.resolveStaffForUser(tenantId, user);
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Cafe settings not found');

    this.validateGeofence(settings, latitude, longitude);

    const faceStatus = effectiveFaceStatus(staff);
    if (faceStatus === CafeFaceEnrollmentStatus.PENDING) {
      throw new BadRequestException(
        'Face photo waiting for cafe admin approval — you cannot check in yet.',
      );
    }
    if (faceStatus === CafeFaceEnrollmentStatus.REJECTED) {
      throw new BadRequestException(
        'Face enrollment was rejected — submit a new photo from My attendance.',
      );
    }
    if (!facePunchReady(staff)) {
      throw new BadRequestException(
        'Face not enrolled — submit your photo from My attendance; admin will approve.',
      );
    }

    await this.uploads.saveStaffPunchPhoto(tenantId, staff.id, file, publicBase);
    const enrolled = staff.faceDescriptorJson as number[] | null;
    if (!enrolled?.length) {
      throw new BadRequestException('Face enrollment invalid — re-upload staff photo');
    }
    const punchBuf = await readMulterFileBuffer(file);
    const punchHash = await hashFromBuffer(punchBuf);
    const confidence = cosineSimilarity(enrolled, punchHash);
    if (confidence < FACE_MATCH_THRESHOLD) {
      throw new BadRequestException(
        `Face did not match (${Math.round(confidence * 100)}%) — try again in good light`,
      );
    }
    const verify = { match: true, confidence };

    if (punchType === 'CHECK_OUT') {
      await this.cash.assertOperatorCounterClosedForCheckout(tenantId, user.id);
    }

    const workDate = new Date(todayIstDate());
    const now = new Date();
    const attendance = await this.prisma.cafeStaffAttendance.upsert({
      where: { staffId_workDate: { staffId: staff.id, workDate } },
      create: {
        tenantId,
        staffId: staff.id,
        workDate,
        checkIn: punchType === 'CHECK_IN' ? now : undefined,
        checkOut: punchType === 'CHECK_OUT' ? now : undefined,
        checkInLat: punchType === 'CHECK_IN' ? latitude : undefined,
        checkInLng: punchType === 'CHECK_IN' ? longitude : undefined,
        checkOutLat: punchType === 'CHECK_OUT' ? latitude : undefined,
        checkOutLng: punchType === 'CHECK_OUT' ? longitude : undefined,
        faceMatchScore: verify.confidence,
      },
      update: {
        ...(punchType === 'CHECK_IN'
          ? {
              checkIn: now,
              checkInLat: latitude,
              checkInLng: longitude,
              faceMatchScore: verify.confidence,
            }
          : {
              checkOut: now,
              checkOutLat: latitude,
              checkOutLng: longitude,
              faceMatchScore: verify.confidence,
            }),
      },
    });

    return {
      attendance,
      faceMatchPct: Math.round(verify.confidence * 100),
      punchType,
    };
  }
}
