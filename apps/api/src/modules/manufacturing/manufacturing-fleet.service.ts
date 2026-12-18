import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufactureFleetOdometerLogStatus,
  ManufactureFleetOdometerReadingType,
  Prisma,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import { AiService } from '../ai/ai.service';
import { readMulterFileBuffer } from '../cafe/cafe-multer.util';
import { ocrOdometerWithGeminiVision } from './fleet-odometer-gemini.util';
import { extractOdometerCandidates, parseOdometerKmFromOcrText } from './fleet-odometer-ocr.util';
import type {
  ConfirmFleetOdometerLogDto,
  CreateFleetMaintenanceDto,
  CreateMfgFleetVehicleDto,
  ReviewFleetOdometerLogDto,
  SubmitFleetOdometerLogDto,
  UpdateMfgFleetVehicleDto,
  UpsertFleetVehicleDocumentDto,
} from './dto/manufacturing-fleet.dto';

function startOfDayUtc(dateStr: string): Date {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid logDate');
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function serviceKmReminder(
  currentOdometerKm: number,
  serviceIntervalKm: number,
  lastMaintenance?: { odometerKm: number; nextDueKm: number | null } | null,
) {
  const interval = serviceIntervalKm > 0 ? serviceIntervalKm : 10000;
  const lastKm = lastMaintenance?.odometerKm ?? 0;
  const nextDueKm = lastMaintenance?.nextDueKm ?? lastKm + interval;
  const kmRemaining = nextDueKm - currentOdometerKm;
  let status: 'ok' | 'due_soon' | 'overdue' = 'ok';
  if (kmRemaining <= 0) status = 'overdue';
  else if (kmRemaining <= Math.min(500, Math.round(interval * 0.05))) status = 'due_soon';
  return { nextDueKm, kmRemaining, status };
}

function mapVehicle(v: {
  id: string;
  registrationNo: string;
  nickname: string | null;
  vehicleType: string;
  fuelType: string;
  status: string;
  primaryRetailBranchId: string | null;
  currentOdometerKm: number;
  serviceIntervalKm?: number;
  maxDailyKm: number;
  photoUrl?: string | null;
  branchLinks?: Array<{ retailBranchId: string; isPrimary: boolean; retailBranch?: { name: string } }>;
}) {
  return {
    id: v.id,
    registrationNo: v.registrationNo,
    nickname: v.nickname,
    vehicleType: v.vehicleType,
    fuelType: v.fuelType,
    status: v.status,
    primaryRetailBranchId: v.primaryRetailBranchId,
    currentOdometerKm: v.currentOdometerKm,
    serviceIntervalKm: v.serviceIntervalKm ?? 10000,
    maxDailyKm: v.maxDailyKm,
    photoUrl: v.photoUrl ?? null,
    retailBranchIds: v.branchLinks?.map((b) => b.retailBranchId) ?? [],
    branches:
      v.branchLinks?.map((b) => ({
        id: b.retailBranchId,
        name: b.retailBranch?.name,
        isPrimary: b.isPrimary,
      })) ?? [],
  };
}

@Injectable()
export class ManufacturingFleetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: ManufacturingUploadService,
    private readonly ai: AiService,
    private readonly config: ConfigService,
  ) {}

  async listVehicles(tenantId: string, retailBranchId?: string, includeRetired = false) {
    const where: Prisma.ManufactureFleetVehicleWhereInput = {
      tenantId,
      ...(includeRetired ? {} : { status: { not: 'RETIRED' } }),
    };
    if (retailBranchId) {
      where.OR = [
        { primaryRetailBranchId: retailBranchId },
        { branchLinks: { some: { retailBranchId } } },
      ];
    }
    const rows = await this.prisma.manufactureFleetVehicle.findMany({
      where,
      orderBy: { registrationNo: 'asc' },
      include: {
        branchLinks: { include: { retailBranch: { select: { name: true } } } },
      },
    });
    return { vehicles: rows.map(mapVehicle) };
  }

  async createVehicle(tenantId: string, dto: CreateMfgFleetVehicleDto, userId?: string) {
    const reg = dto.registrationNo.trim().toUpperCase();
    const primaryRetailBranchId = dto.primaryRetailBranchId?.trim() || undefined;
    const branchIds = [...new Set((dto.retailBranchIds ?? []).filter(Boolean))];
    if (primaryRetailBranchId && !branchIds.includes(primaryRetailBranchId)) {
      branchIds.push(primaryRetailBranchId);
    }

    const prior = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { tenantId, registrationNo: reg },
    });
    if (prior) {
      if (prior.status !== 'RETIRED') {
        throw new ConflictException(
          `${reg} is already on the fleet list. Use Edit on that row instead of adding again.`,
        );
      }
      await this.prisma.manufactureFleetVehicleBranch.deleteMany({
        where: { vehicleId: prior.id, tenantId },
      });
      if (branchIds.length) {
        await this.prisma.manufactureFleetVehicleBranch.createMany({
          data: branchIds.map((id) => ({
            tenantId,
            vehicleId: prior.id,
            retailBranchId: id,
            isPrimary: id === primaryRetailBranchId,
          })),
        });
      }
      const vehicle = await this.prisma.manufactureFleetVehicle.update({
        where: { id: prior.id },
        data: {
          nickname: dto.nickname?.trim(),
          vehicleType: dto.vehicleType ?? prior.vehicleType,
          fuelType: dto.fuelType ?? prior.fuelType,
          status: 'ACTIVE',
          primaryRetailBranchId: primaryRetailBranchId ?? null,
          legalEntityId: dto.legalEntityId,
          maxDailyKm: dto.maxDailyKm ?? prior.maxDailyKm,
          serviceIntervalKm: dto.serviceIntervalKm ?? prior.serviceIntervalKm,
          notes: dto.notes?.trim(),
          ...(dto.photoUrl?.trim() ? { photoUrl: dto.photoUrl.trim() } : {}),
        },
        include: {
          branchLinks: { include: { retailBranch: { select: { name: true } } } },
        },
      });
      return {
        vehicle: mapVehicle(vehicle),
        reactivated: true,
        message: `${reg} was restored to the fleet (history kept). Upload photo if needed.`,
      };
    }

    const vehicle = await this.prisma.manufactureFleetVehicle.create({
      data: {
        tenantId,
        registrationNo: reg,
        nickname: dto.nickname?.trim(),
        vehicleType: dto.vehicleType ?? 'CAR',
        fuelType: dto.fuelType ?? 'PETROL',
        primaryRetailBranchId,
        legalEntityId: dto.legalEntityId,
        maxDailyKm: dto.maxDailyKm ?? 500,
        serviceIntervalKm: dto.serviceIntervalKm ?? 10000,
        notes: dto.notes?.trim(),
        photoUrl: dto.photoUrl?.trim(),
        createdBy: userId,
        branchLinks: branchIds.length
          ? {
              create: branchIds.map((id) => ({
                tenantId,
                retailBranchId: id,
                isPrimary: id === primaryRetailBranchId,
              })),
            }
          : undefined,
      },
      include: {
        branchLinks: { include: { retailBranch: { select: { name: true } } } },
      },
    });
    return { vehicle: mapVehicle(vehicle) };
  }

  async updateVehicle(tenantId: string, id: string, dto: UpdateMfgFleetVehicleDto) {
    const existing = await this.prisma.manufactureFleetVehicle.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Vehicle not found');

    const primaryRetailBranchId =
      dto.primaryRetailBranchId !== undefined
        ? dto.primaryRetailBranchId?.trim() || null
        : undefined;

    if (dto.retailBranchIds !== undefined) {
      const branchIds = [...new Set(dto.retailBranchIds.filter(Boolean))];
      await this.prisma.manufactureFleetVehicleBranch.deleteMany({ where: { vehicleId: id, tenantId } });
      if (branchIds.length) {
        await this.prisma.manufactureFleetVehicleBranch.createMany({
          data: branchIds.map((bid) => ({
            tenantId,
            vehicleId: id,
            retailBranchId: bid,
            isPrimary: bid === (primaryRetailBranchId ?? existing.primaryRetailBranchId),
          })),
        });
      } else if (primaryRetailBranchId === undefined) {
        await this.prisma.manufactureFleetVehicle.update({
          where: { id },
          data: { primaryRetailBranchId: null },
        });
      }
    }

    const vehicle = await this.prisma.manufactureFleetVehicle.update({
      where: { id },
      data: {
        registrationNo: dto.registrationNo?.trim().toUpperCase(),
        nickname: dto.nickname?.trim(),
        vehicleType: dto.vehicleType,
        fuelType: dto.fuelType,
        status: dto.status,
        ...(primaryRetailBranchId !== undefined && { primaryRetailBranchId }),
        legalEntityId: dto.legalEntityId,
        maxDailyKm: dto.maxDailyKm,
        serviceIntervalKm: dto.serviceIntervalKm,
        notes: dto.notes?.trim(),
        ...(dto.photoUrl !== undefined && { photoUrl: dto.photoUrl?.trim() || null }),
      },
      include: {
        branchLinks: { include: { retailBranch: { select: { name: true } } } },
      },
    });
    return { vehicle: mapVehicle(vehicle) };
  }

  async retireVehicle(tenantId: string, id: string) {
    const existing = await this.prisma.manufactureFleetVehicle.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Vehicle not found');
    const vehicle = await this.prisma.manufactureFleetVehicle.update({
      where: { id },
      data: { status: 'RETIRED' },
      include: {
        branchLinks: { include: { retailBranch: { select: { name: true } } } },
      },
    });
    return { vehicle: mapVehicle(vehicle), message: 'Vehicle removed from active fleet' };
  }

  async setVehiclePhoto(tenantId: string, id: string, photoUrl: string) {
    const existing = await this.prisma.manufactureFleetVehicle.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Vehicle not found');
    const vehicle = await this.prisma.manufactureFleetVehicle.update({
      where: { id },
      data: { photoUrl: photoUrl.trim() },
      include: {
        branchLinks: { include: { retailBranch: { select: { name: true } } } },
      },
    });
    return { vehicle: mapVehicle(vehicle) };
  }

  async branchDashboard(tenantId: string, retailBranchId: string, logDate?: string) {
    const date = startOfDayUtc(logDate ?? new Date().toISOString().slice(0, 10));
    const { vehicles } = await this.listVehicles(tenantId, retailBranchId);
    const logs = await this.prisma.manufactureFleetOdometerLog.findMany({
      where: { tenantId, retailBranchId, logDate: date },
    });
    const byVehicle = new Map(logs.map((l) => [`${l.vehicleId}:${l.readingType}`, l]));
    const today = vehicles.map((v) => {
      const start = byVehicle.get(`${v.id}:DAY_START`);
      const end = byVehicle.get(`${v.id}:DAY_END`);
      const startApproved = start?.status === 'APPROVED';
      const endApproved = end?.status === 'APPROVED';
      const startRejected = start?.status === 'REJECTED';
      const endRejected = end?.status === 'REJECTED';
      const startKm = start?.odometerKm ?? null;
      const endKm = end?.odometerKm ?? null;
      const kmToday =
        startKm != null &&
        endKm != null &&
        endKm >= startKm &&
        !startRejected &&
        !endRejected
          ? endKm - startKm
          : null;
      const kmTodayApproved =
        kmToday != null && startApproved && endApproved ? true : kmToday != null ? false : null;
      const hasStart = Boolean(start) && !startRejected;
      /** End allowed once start is saved (pending/flagged OK) — manager review is separate. */
      const startOpen = !hasStart;
      const endOpen = hasStart && (!end || endRejected);
      return {
        ...v,
        dayStart: start ? this.mapLog(start) : null,
        dayEnd: end ? this.mapLog(end) : null,
        startKm,
        endKm,
        kmToday,
        kmTodayApproved,
        needsStart: startOpen,
        needsEnd: endOpen,
      };
    });
    const pendingReview = await this.prisma.manufactureFleetOdometerLog.count({
      where: {
        tenantId,
        retailBranchId,
        status: { in: ['PENDING', 'FLAGGED'] },
      },
    });
    return { logDate: date.toISOString().slice(0, 10), vehicles: today, pendingReview };
  }

  /** Live camera preview — OCR only, no log row (mobile polls while framing odometer). */
  async previewOdometerOcr(file: Express.Multer.File, lastKnownKm?: number) {
    const { ocrRawText, ocrCandidates, ocrEngine, ocrHint } = await this.runOdometerOcrOnFile(
      file,
      lastKnownKm,
    );
    return {
      ocrRawPreview: ocrRawText ? ocrRawText.slice(0, 800) : '',
      ocrCandidates,
      ocrEngine,
      ocrHint,
    };
  }

  private async multerFileWithBuffer(file: Express.Multer.File): Promise<Express.Multer.File> {
    if (file.buffer?.length) return file;
    const buffer = await readMulterFileBuffer(file);
    return { ...file, buffer };
  }

  private async runOdometerOcrOnFile(
    file: Express.Multer.File,
    anchorKm?: number,
  ): Promise<{
    ocrRawText: string;
    ocrCandidates: number[];
    suggestedKm: number | null;
    ocrConfidence: number;
    ocrEngine: string;
    ocrHint?: string;
  }> {
    let ocrRawText = '';
    let ocrConfidence = 0;
    let ocrEngine = 'none';
    let suggestedKm: number | null = null;
    let ocrHint: string | undefined;

    const upload = await this.multerFileWithBuffer(file);

    const geminiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    const geminiModel =
      this.config.get<string>('GEMINI_MODEL')?.trim() || 'gemini-2.5-flash-lite';

    const geminiModels = [geminiModel, 'gemini-2.5-flash-lite'].filter(
      (m, i, a) => a.indexOf(m) === i,
    );

    const applyGemini = async () => {
      if (!geminiKey) return;
      let geminiText: string | null = null;
      for (const model of geminiModels) {
        geminiText = await ocrOdometerWithGeminiVision(upload, geminiKey, model);
        if (geminiText?.trim()) break;
      }
      if (!geminiText) return;
      ocrRawText = geminiText;
      ocrEngine = 'gemini-vision';
      const parsed = parseOdometerKmFromOcrText(ocrRawText, anchorKm);
      suggestedKm = parsed.km;
      ocrConfidence = parsed.confidence;
    };

    // Odometer: Gemini first (works without ai-service on :8000; ai-service often empty/slow).
    if (geminiKey) {
      await applyGemini();
    }

    if (!ocrRawText.trim()) {
      try {
        const ocr = await this.ai.ocrRawText(upload);
        ocrRawText = ocr.text ?? '';
        ocrEngine = (ocr as { engine?: string }).engine ?? 'ai-service';
        const parsed = parseOdometerKmFromOcrText(ocrRawText, anchorKm);
        suggestedKm = parsed.km;
        ocrConfidence = parsed.confidence;
      } catch {
        if (!geminiKey) await applyGemini();
      }
    }

    if (!ocrRawText.trim()) {
      ocrHint = geminiKey
        ? 'OCR could not read digits — wipe glass, zoom odometer in white frame, tap Scan now'
        : 'OCR offline — start AI service :8000 or set GEMINI_API_KEY in .env, restart pnpm dev:api';
    }

    const ocrCandidates =
      ocrRawText.length > 0 ? extractOdometerCandidates(ocrRawText, anchorKm) : [];

    if (!ocrCandidates.length && ocrRawText && !ocrHint) {
      ocrHint = 'Text seen but no km — move closer to odometer window only';
    }

    return { ocrRawText, ocrCandidates, suggestedKm, ocrConfidence, ocrEngine, ocrHint };
  }

  async submitOdometerPhoto(
    tenantId: string,
    userId: string,
    dto: SubmitFleetOdometerLogDto,
    file: Express.Multer.File,
  ) {
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: dto.vehicleId, tenantId, status: { not: 'RETIRED' } },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    await this.assertBranchAccess(tenantId, dto.vehicleId, dto.retailBranchId);

    const saved = await this.uploads.saveFleetOdometerPhoto(file, tenantId);

    const clientText = dto.clientOcrText?.trim() ?? '';
    const skipServerOcr =
      dto.skipServerOcr === '1' ||
      dto.skipServerOcr === 'true' ||
      dto.skipServerOcr === 'yes';

    let ocrRawText = '';
    let suggestedKm: number | null = null;
    let ocrConfidence = 0;
    let ocrEngine = '';

    if (
      skipServerOcr &&
      clientText &&
      dto.deviceSuggestedKm != null &&
      dto.deviceSuggestedKm >= 10 &&
      dto.deviceSuggestedKm <= 9_999_999
    ) {
      ocrRawText = clientText.slice(0, 8000);
      suggestedKm = dto.deviceSuggestedKm;
      ocrConfidence = 0.88;
      ocrEngine = 'mobile-preview';
    } else {
      const ocr = await this.runOdometerOcrOnFile(file, vehicle.currentOdometerKm);
      ocrRawText = ocr.ocrRawText;
      suggestedKm = ocr.suggestedKm;
      ocrConfidence = ocr.ocrConfidence;
      ocrEngine = ocr.ocrEngine;

      if (clientText && !ocrRawText) {
        ocrRawText = clientText.slice(0, 8000);
        ocrEngine = 'mlkit-device';
        const parsed = parseOdometerKmFromOcrText(ocrRawText, vehicle.currentOdometerKm);
        suggestedKm = parsed.km;
        ocrConfidence = Math.max(ocrConfidence ?? 0, parsed.confidence);
      }
      if (
        dto.deviceSuggestedKm != null &&
        dto.deviceSuggestedKm >= 10 &&
        dto.deviceSuggestedKm <= 9_999_999
      ) {
        suggestedKm = dto.deviceSuggestedKm;
        ocrConfidence = Math.max(ocrConfidence ?? 0, 0.75);
      }
    }

    const ocrCandidates =
      ocrRawText.length > 0
        ? extractOdometerCandidates(ocrRawText, vehicle.currentOdometerKm)
        : [];

    const logDate = startOfDayUtc(dto.logDate);
    const readingType = dto.readingType as ManufactureFleetOdometerReadingType;

    const existing = await this.prisma.manufactureFleetOdometerLog.findUnique({
      where: {
        vehicleId_logDate_readingType: {
          vehicleId: dto.vehicleId,
          logDate,
          readingType,
        },
      },
    });
    if (existing && existing.status === 'APPROVED') {
      throw new BadRequestException('This reading is already approved for the day');
    }

    const placeholderKm = suggestedKm ?? vehicle.currentOdometerKm;
    const flags: string[] = [];
    if (!suggestedKm) flags.push('LOW_OCR_CONFIDENCE');
    if (ocrConfidence != null && ocrConfidence < 0.6) flags.push('LOW_OCR_CONFIDENCE');

    const log = existing
      ? await this.prisma.manufactureFleetOdometerLog.update({
          where: { id: existing.id },
          data: {
            photoUrl: saved.url,
            ocrRawText,
            ocrConfidence,
            ocrEngine,
            odometerKm: placeholderKm,
            captureLat: dto.captureLat,
            captureLng: dto.captureLng,
            captureAt: dto.captureAt ? new Date(dto.captureAt) : new Date(),
            loggedByUserId: userId,
            status: 'PENDING',
            flags,
            stockTransferId: dto.stockTransferId,
          },
        })
      : await this.prisma.manufactureFleetOdometerLog.create({
          data: {
            tenantId,
            vehicleId: dto.vehicleId,
            retailBranchId: dto.retailBranchId,
            loggedByUserId: userId,
            logDate,
            readingType,
            odometerKm: placeholderKm,
            photoUrl: saved.url,
            ocrRawText,
            ocrConfidence,
            ocrEngine,
            captureLat: dto.captureLat,
            captureLng: dto.captureLng,
            captureAt: dto.captureAt ? new Date(dto.captureAt) : new Date(),
            status: 'PENDING',
            flags,
            stockTransferId: dto.stockTransferId,
          },
        });

    const base = {
      log: this.mapLog(log),
      suggestedKm,
      ocrCandidates,
      ocrRawPreview: ocrRawText ? ocrRawText.slice(0, 800) : '',
      ocrConfidence,
      requiresConfirm: true,
    };

    const confirmKm = dto.confirmOdometerKm;
    if (confirmKm != null && confirmKm >= 0 && confirmKm <= 9_999_999) {
      const confirmed = await this.confirmOdometerLog(tenantId, log.id, userId, {
        odometerKm: confirmKm,
      });
      return { ...base, log: confirmed.log, requiresConfirm: false };
    }

    return base;
  }

  async confirmOdometerLog(
    tenantId: string,
    logId: string,
    userId: string,
    dto: ConfirmFleetOdometerLogDto,
  ) {
    const log = await this.prisma.manufactureFleetOdometerLog.findFirst({
      where: { id: logId, tenantId },
      include: { vehicle: true },
    });
    if (!log) throw new NotFoundException('Log not found');
    if (log.status === 'APPROVED') throw new BadRequestException('Already approved');

    const flags = [...log.flags];
    const km = dto.odometerKm;
    const vehicle = log.vehicle;

    if (km < vehicle.currentOdometerKm) {
      flags.push('READING_DOWN');
    }

    if (log.readingType === 'DAY_END') {
      const start = await this.prisma.manufactureFleetOdometerLog.findUnique({
        where: {
          vehicleId_logDate_readingType: {
            vehicleId: log.vehicleId,
            logDate: log.logDate,
            readingType: 'DAY_START',
          },
        },
      });
      if (start && km < start.odometerKm) {
        throw new BadRequestException('End reading cannot be less than start reading');
      }
      if (start) {
        const delta = km - start.odometerKm;
        if (delta > vehicle.maxDailyKm) flags.push('JUMP_TOO_HIGH');
      }
    }

    const status: ManufactureFleetOdometerLogStatus =
      flags.includes('READING_DOWN') || flags.includes('JUMP_TOO_HIGH') ? 'FLAGGED' : 'APPROVED';

    const updated = await this.prisma.manufactureFleetOdometerLog.update({
      where: { id: logId },
      data: {
        odometerKm: km,
        flags: [...new Set(flags)],
        status,
        reviewedByUserId: status === 'APPROVED' ? userId : undefined,
        reviewedAt: status === 'APPROVED' ? new Date() : undefined,
      },
    });

    if (status === 'APPROVED' && km > vehicle.currentOdometerKm) {
      await this.prisma.manufactureFleetVehicle.update({
        where: { id: vehicle.id },
        data: { currentOdometerKm: km },
      });
    }

    return { log: this.mapLog(updated) };
  }

  async reviewLog(tenantId: string, logId: string, userId: string, dto: ReviewFleetOdometerLogDto) {
    const log = await this.prisma.manufactureFleetOdometerLog.findFirst({
      where: { id: logId, tenantId },
      include: { vehicle: true },
    });
    if (!log) throw new NotFoundException('Log not found');

    if (dto.action === 'reject') {
      const updated = await this.prisma.manufactureFleetOdometerLog.update({
        where: { id: logId },
        data: {
          status: 'REJECTED',
          reviewNote: dto.reviewNote,
          reviewedByUserId: userId,
          reviewedAt: new Date(),
        },
      });
      return { log: this.mapLog(updated) };
    }

    const km = dto.correctedOdometerKm ?? log.odometerKm;
    if (km < log.vehicle.currentOdometerKm && !dto.correctedOdometerKm) {
      throw new BadRequestException('Corrected odometer required when below last approved reading');
    }

    const updated = await this.prisma.manufactureFleetOdometerLog.update({
      where: { id: logId },
      data: {
        odometerKm: km,
        status: 'APPROVED',
        reviewNote: dto.reviewNote,
        reviewedByUserId: userId,
        reviewedAt: new Date(),
      },
    });

    if (km > log.vehicle.currentOdometerKm) {
      await this.prisma.manufactureFleetVehicle.update({
        where: { id: log.vehicle.id },
        data: { currentOdometerKm: km },
      });
    }

    return { log: this.mapLog(updated) };
  }

  async listLogs(
    tenantId: string,
    opts: { retailBranchId?: string; vehicleId?: string; status?: string; from?: string; to?: string },
  ) {
    const where: Prisma.ManufactureFleetOdometerLogWhereInput = { tenantId };
    if (opts.retailBranchId) where.retailBranchId = opts.retailBranchId;
    if (opts.vehicleId) where.vehicleId = opts.vehicleId;
    if (opts.status) where.status = opts.status as ManufactureFleetOdometerLogStatus;
    if (opts.from || opts.to) {
      where.logDate = {};
      if (opts.from) where.logDate.gte = startOfDayUtc(opts.from);
      if (opts.to) where.logDate.lte = startOfDayUtc(opts.to);
    }
    const logs = await this.prisma.manufactureFleetOdometerLog.findMany({
      where,
      orderBy: [{ logDate: 'desc' }, { createdAt: 'desc' }],
      take: 200,
      include: {
        vehicle: { select: { registrationNo: true, nickname: true } },
        retailBranch: { select: { name: true } },
      },
    });
    return {
      logs: logs.map((l) => ({
        ...this.mapLog(l),
        vehicleRegistrationNo: l.vehicle.registrationNo,
        vehicleNickname: l.vehicle.nickname,
        retailBranchName: l.retailBranch.name,
      })),
    };
  }

  async createMaintenance(tenantId: string, userId: string, dto: CreateFleetMaintenanceDto) {
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: dto.vehicleId, tenantId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const interval = vehicle.serviceIntervalKm > 0 ? vehicle.serviceIntervalKm : 10000;
    const nextDueKm =
      dto.nextDueKm ?? dto.odometerKm + interval;

    const row = await this.prisma.manufactureFleetMaintenance.create({
      data: {
        tenantId,
        vehicleId: dto.vehicleId,
        serviceDate: startOfDayUtc(dto.serviceDate),
        odometerKm: dto.odometerKm,
        vendorName: dto.vendorName?.trim(),
        description: dto.description?.trim(),
        amountInr: dto.amountInr,
        nextDueKm,
        nextDueDate: dto.nextDueDate ? startOfDayUtc(dto.nextDueDate) : undefined,
        invoiceDocUrl: dto.invoiceDocUrl?.trim() || undefined,
        loggedByUserId: userId,
      },
    });

    if (dto.odometerKm > vehicle.currentOdometerKm) {
      await this.prisma.manufactureFleetVehicle.update({
        where: { id: vehicle.id },
        data: { currentOdometerKm: dto.odometerKm, status: 'ACTIVE' },
      });
    }

    return { maintenance: row };
  }

  async listMaintenance(tenantId: string, vehicleId: string) {
    const rows = await this.prisma.manufactureFleetMaintenance.findMany({
      where: { tenantId, vehicleId },
      orderBy: { serviceDate: 'desc' },
      take: 100,
    });
    return { maintenance: rows };
  }

  private mapDocument(d: {
    id: string;
    vehicleId: string;
    docType: string;
    documentNo: string | null;
    issuedOn: Date | null;
    expiresOn: Date | null;
    fileUrl: string | null;
    notes: string | null;
    updatedAt: Date;
  }) {
    const today = new Date().toISOString().slice(0, 10);
    const exp = d.expiresOn?.toISOString().slice(0, 10) ?? null;
    let expiryStatus: 'ok' | 'expiring' | 'expired' | 'unknown' = 'unknown';
    if (exp) {
      if (exp < today) expiryStatus = 'expired';
      else {
        const warn = new Date();
        warn.setDate(warn.getDate() + 30);
        expiryStatus = exp <= warn.toISOString().slice(0, 10) ? 'expiring' : 'ok';
      }
    }
    return {
      id: d.id,
      vehicleId: d.vehicleId,
      docType: d.docType,
      documentNo: d.documentNo,
      issuedOn: d.issuedOn?.toISOString().slice(0, 10) ?? null,
      expiresOn: exp,
      fileUrl: d.fileUrl,
      notes: d.notes,
      expiryStatus,
      updatedAt: d.updatedAt.toISOString(),
    };
  }

  async listVehicleDocuments(tenantId: string, vehicleId: string) {
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: vehicleId, tenantId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    const rows = await this.prisma.manufactureFleetVehicleDocument.findMany({
      where: { tenantId, vehicleId },
      orderBy: [{ docType: 'asc' }, { expiresOn: 'asc' }],
    });
    return { documents: rows.map((r) => this.mapDocument(r)) };
  }

  async upsertVehicleDocument(
    tenantId: string,
    vehicleId: string,
    userId: string | undefined,
    dto: UpsertFleetVehicleDocumentDto,
  ) {
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: vehicleId, tenantId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const existing = await this.prisma.manufactureFleetVehicleDocument.findFirst({
      where: { tenantId, vehicleId, docType: dto.docType },
    });

    const data = {
      documentNo: dto.documentNo?.trim() || null,
      issuedOn: dto.issuedOn ? startOfDayUtc(dto.issuedOn) : null,
      expiresOn: dto.expiresOn ? startOfDayUtc(dto.expiresOn) : null,
      fileUrl: dto.fileUrl?.trim() || null,
      notes: dto.notes?.trim() || null,
      createdBy: userId,
    };

    const row = existing
      ? await this.prisma.manufactureFleetVehicleDocument.update({
          where: { id: existing.id },
          data,
        })
      : await this.prisma.manufactureFleetVehicleDocument.create({
          data: {
            tenantId,
            vehicleId,
            docType: dto.docType,
            ...data,
          },
        });

    return { document: this.mapDocument(row) };
  }

  async deleteVehicleDocument(tenantId: string, documentId: string) {
    const row = await this.prisma.manufactureFleetVehicleDocument.findFirst({
      where: { id: documentId, tenantId },
    });
    if (!row) throw new NotFoundException('Document not found');
    await this.prisma.manufactureFleetVehicleDocument.delete({ where: { id: documentId } });
    return { deleted: true };
  }

  async setVehicleDocumentFile(tenantId: string, documentId: string, fileUrl: string) {
    const row = await this.prisma.manufactureFleetVehicleDocument.findFirst({
      where: { id: documentId, tenantId },
    });
    if (!row) throw new NotFoundException('Document not found');
    const updated = await this.prisma.manufactureFleetVehicleDocument.update({
      where: { id: documentId },
      data: { fileUrl },
    });
    return { document: this.mapDocument(updated) };
  }

  async getVehicleReport(tenantId: string, vehicleId: string, logDate?: string) {
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: vehicleId, tenantId },
      include: {
        branchLinks: { include: { retailBranch: { select: { name: true, code: true } } } },
      },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const today = logDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 8)}01`;
    const yearStart = `${today.slice(0, 4)}-01-01`;

    const [lastMaintenance, documents, kmMonth, kmYear] = await Promise.all([
      this.prisma.manufactureFleetMaintenance.findFirst({
        where: { tenantId, vehicleId },
        orderBy: { serviceDate: 'desc' },
      }),
      this.prisma.manufactureFleetVehicleDocument.findMany({
        where: { tenantId, vehicleId },
        orderBy: { expiresOn: 'asc' },
      }),
      this.fleetReport(tenantId, monthStart, today),
      this.fleetReport(tenantId, yearStart, today),
    ]);

    const reg = vehicle.registrationNo;
    const kmMtd = kmMonth.days
      .filter((d) => d.vehicleRegistrationNo === reg)
      .reduce((s, d) => s + d.km, 0);
    const kmYtd = kmYear.days
      .filter((d) => d.vehicleRegistrationNo === reg)
      .reduce((s, d) => s + d.km, 0);

    const docRows = documents.map((d) => this.mapDocument(d));
    const expiredDocs = docRows.filter((d) => d.expiryStatus === 'expired').length;
    const expiringDocs = docRows.filter((d) => d.expiryStatus === 'expiring').length;

    const serviceReminder = serviceKmReminder(vehicle.currentOdometerKm, vehicle.serviceIntervalKm, lastMaintenance);

    return {
      vehicle: mapVehicle(vehicle),
      lastMaintenance: lastMaintenance
        ? {
            serviceDate: lastMaintenance.serviceDate.toISOString().slice(0, 10),
            odometerKm: lastMaintenance.odometerKm,
            vendorName: lastMaintenance.vendorName,
            description: lastMaintenance.description,
            amountInr: lastMaintenance.amountInr != null ? Number(lastMaintenance.amountInr) : null,
            nextDueKm: lastMaintenance.nextDueKm,
            nextDueDate: lastMaintenance.nextDueDate?.toISOString().slice(0, 10) ?? null,
          }
        : null,
      serviceReminder,
      documents: docRows,
      expiredDocs,
      expiringDocs,
      kmMtd: Math.round(kmMtd),
      kmYtd: Math.round(kmYtd),
      reportDate: today,
    };
  }

  async fleetOverviewReport(tenantId: string, retailBranchId?: string) {
    const { vehicles } = await this.listVehicles(tenantId, retailBranchId);
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 8)}01`;
    const kmBlock = await this.fleetReport(tenantId, monthStart, today, retailBranchId);

    const kmByReg = new Map<string, number>();
    for (const d of kmBlock.days ?? []) {
      kmByReg.set(
        d.vehicleRegistrationNo,
        (kmByReg.get(d.vehicleRegistrationNo) ?? 0) + d.km,
      );
    }

    const vehicleIds = vehicles.map((v) => v.id);
    const [maintenanceRows, documentRows] = await Promise.all([
      this.prisma.manufactureFleetMaintenance.findMany({
        where: { tenantId, vehicleId: { in: vehicleIds } },
        orderBy: { serviceDate: 'desc' },
      }),
      this.prisma.manufactureFleetVehicleDocument.findMany({
        where: { tenantId, vehicleId: { in: vehicleIds } },
      }),
    ]);

    const lastServiceByVehicle = new Map<string, (typeof maintenanceRows)[0]>();
    for (const m of maintenanceRows) {
      if (!lastServiceByVehicle.has(m.vehicleId)) lastServiceByVehicle.set(m.vehicleId, m);
    }

    const docsByVehicle = new Map<string, ReturnType<typeof this.mapDocument>[]>();
    for (const d of documentRows) {
      const mapped = this.mapDocument(d);
      const list = docsByVehicle.get(d.vehicleId) ?? [];
      list.push(mapped);
      docsByVehicle.set(d.vehicleId, list);
    }

    let fleetKmMtd = 0;
    let vehiclesWithExpiredDocs = 0;
    let vehiclesWithExpiringDocs = 0;

    const rows = vehicles.map((v) => {
      const docs = docsByVehicle.get(v.id) ?? [];
      const expired = docs.filter((d) => d.expiryStatus === 'expired').length;
      const expiring = docs.filter((d) => d.expiryStatus === 'expiring').length;
      if (expired > 0) vehiclesWithExpiredDocs += 1;
      if (expiring > 0) vehiclesWithExpiringDocs += 1;
      const kmMtd = kmByReg.get(v.registrationNo) ?? 0;
      fleetKmMtd += kmMtd;
      const svc = lastServiceByVehicle.get(v.id);
      const reminder = serviceKmReminder(v.currentOdometerKm, v.serviceIntervalKm ?? 10000, svc);
      return {
        ...v,
        kmMtd: Math.round(kmMtd),
        lastServiceDate: svc?.serviceDate.toISOString().slice(0, 10) ?? null,
        lastServiceOdometerKm: svc?.odometerKm ?? null,
        nextServiceDueDate: svc?.nextDueDate?.toISOString().slice(0, 10) ?? null,
        nextServiceDueKm: reminder.nextDueKm,
        serviceKmRemaining: reminder.kmRemaining,
        serviceStatus: reminder.status,
        documentCount: docs.length,
        expiredDocs: expired,
        expiringDocs: expiring,
        documents: docs.map((d) => ({
          docType: d.docType,
          documentNo: d.documentNo,
          expiresOn: d.expiresOn,
          expiryStatus: d.expiryStatus,
        })),
      };
    });

    return {
      asOf: today,
      from: monthStart,
      to: today,
      retailBranchId: retailBranchId ?? null,
      fleetKmMtd: Math.round(fleetKmMtd),
      vehiclesWithExpiredDocs,
      vehiclesWithExpiringDocs,
      vehicles: rows,
    };
  }

  async fleetReport(tenantId: string, from: string, to: string, retailBranchId?: string) {
    const where: Prisma.ManufactureFleetOdometerLogWhereInput = {
      tenantId,
      status: 'APPROVED',
      logDate: { gte: startOfDayUtc(from), lte: startOfDayUtc(to) },
    };
    if (retailBranchId) where.retailBranchId = retailBranchId;

    const logs = await this.prisma.manufactureFleetOdometerLog.findMany({
      where,
      include: {
        vehicle: { select: { registrationNo: true, nickname: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });

    const byVehicleDay = new Map<
      string,
      {
        start?: number;
        end?: number;
        reg: string;
        branchId: string;
        branchCode?: string;
        branchName?: string;
      }
    >();
    for (const l of logs) {
      const day = l.logDate.toISOString().slice(0, 10);
      const key = `${l.retailBranchId}:${l.vehicleId}:${day}`;
      const cur =
        byVehicleDay.get(key) ?? {
          reg: l.vehicle.registrationNo,
          branchId: l.retailBranchId,
          branchCode: l.retailBranch?.code,
          branchName: l.retailBranch?.name,
        };
      if (l.readingType === 'DAY_START') cur.start = l.odometerKm;
      if (l.readingType === 'DAY_END') cur.end = l.odometerKm;
      byVehicleDay.set(key, cur);
    }

    let totalKm = 0;
    const days: Array<{
      retailBranchId: string;
      branchCode?: string;
      branchName?: string;
      vehicleRegistrationNo: string;
      logDate: string;
      km: number;
    }> = [];
    const branchKm = new Map<string, { branchId: string; branchCode?: string; branchName?: string; totalKm: number }>();
    for (const [key, v] of byVehicleDay) {
      if (v.start != null && v.end != null && v.end >= v.start) {
        const km = v.end - v.start;
        totalKm += km;
        const logDate = key.split(':')[2]!;
        days.push({
          retailBranchId: v.branchId,
          branchCode: v.branchCode,
          branchName: v.branchName,
          vehicleRegistrationNo: v.reg,
          logDate,
          km,
        });
        const br =
          branchKm.get(v.branchId) ?? {
            branchId: v.branchId,
            branchCode: v.branchCode,
            branchName: v.branchName,
            totalKm: 0,
          };
        br.totalKm += km;
        branchKm.set(v.branchId, br);
      }
    }

    const byBranch = [...branchKm.values()]
      .map((b) => ({ ...b, totalKm: Math.round(b.totalKm) }))
      .sort((a, b) => b.totalKm - a.totalKm);

    return { from, to, retailBranchId, totalKm, days, byBranch };
  }

  async linkStockTransfer(tenantId: string, transferId: string, fleetVehicleId: string) {
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: fleetVehicleId, tenantId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id: transferId, tenantId },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');

    const updated = await this.prisma.manufactureStockTransfer.update({
      where: { id: transferId },
      data: {
        fleetVehicleId,
        vehicleNo: vehicle.registrationNo,
      },
    });
    return { transfer: { id: updated.id, fleetVehicleId: updated.fleetVehicleId, vehicleNo: updated.vehicleNo } };
  }

  private async assertBranchAccess(tenantId: string, vehicleId: string, retailBranchId: string) {
    const link = await this.prisma.manufactureFleetVehicleBranch.findFirst({
      where: { tenantId, vehicleId, retailBranchId },
    });
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: vehicleId, tenantId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    if (vehicle.primaryRetailBranchId === retailBranchId || link) return;
    throw new ForbiddenException('Vehicle is not assigned to this branch');
  }

  private mapLog(l: {
    id: string;
    vehicleId: string;
    retailBranchId: string;
    logDate: Date;
    readingType: string;
    odometerKm: number;
    photoUrl: string;
    ocrRawText: string | null;
    ocrConfidence: Prisma.Decimal | null;
    status: string;
    flags: string[];
    suggestedKm?: number;
  }) {
    return {
      id: l.id,
      vehicleId: l.vehicleId,
      retailBranchId: l.retailBranchId,
      logDate: l.logDate.toISOString().slice(0, 10),
      readingType: l.readingType,
      odometerKm: l.odometerKm,
      photoUrl: l.photoUrl,
      ocrRawText: l.ocrRawText,
      ocrConfidence: l.ocrConfidence != null ? Number(l.ocrConfidence) : null,
      status: l.status,
      flags: l.flags,
    };
  }
}
