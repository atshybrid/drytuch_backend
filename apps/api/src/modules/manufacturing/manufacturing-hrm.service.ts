import { derivedSecret, legacySignaturesAccepted, LEGACY_SIGNING_SECRETS } from '../../common/config/secrets.util';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufactureAttendanceStatus,
  ManufactureEmployeeDocType,
  ManufactureEmployeeType,
  ManufactureFaceEnrollmentStatus,
  ManufacturePayrollStatus,
  ManufactureWageType,
  Prisma,
} from '@gumasta/database';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingHrmAdvancedService } from './manufacturing-hrm-advanced.service';
import { ManufacturingHrmTeamService } from './manufacturing-hrm-team.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import { syncUserOrgFromEmployee } from './manufacturing-hrm-org-sync.util';
import {
  assertEmployeeMobileAvailable,
  normalizeTenDigitMobile as normalizeMobile10,
} from './manufacturing-hrm-mobile.util';
import { renderEmployeeIdCardHtml, generateEmployeeIdCardPdfBuffer, generateEmployeeIdCardJpgs } from './manufacturing-hrm-id-card.util';
import {
  computeEmployeeLetterSalary,
  generateEmployeeLetterPdfBuffer,
  mapEmployeeToLetterStudioData,
  renderEmployeeLetterHtml,
  type HrmLetterType,
} from './manufacturing-hrm-letter-template.bridge';
import type { EmployeeIdCardInput } from './manufacturing-hrm-id-card.types';
import { formatIdCardDisplayNumber } from './manufacturing-hrm-id-card-number.util';
import { allocateUniqueEntityCode } from './mfg-entity-code.util';
import {
  buildDocumentChecklist,
  agreementExpiryNoticeForEmployee,
  documentsForEmployeeMobileApp,
  MOBILE_EMPLOYEE_DOC_TYPES,
  maskAadhaar,
  maskBankAccount,
  maskPan,
  mimeForEmployeeDocument,
  openEmployeeDocumentReadStream,
  profilePhotoUrlFromDocuments,
} from './employee-document.util';
import { embedPrintAssetUrl } from './manufacturing-print-media.util';
import { enrichMfgRole, MFG_ROLE_CATALOG, sortEnrichedRoles } from './mfg-role-catalog.util';
import { parseBranchProfile } from './manufacturing-branch-profile.util';
import { parseHrmConfig } from './manufacturing-hrm-config.util';
import {
  DEFAULT_INCENTIVE_CYCLE,
  DEFAULT_PAYROLL_CYCLE,
  parseIncentiveCycle,
  parsePayrollCycle,
  resolveIncentiveSalesPeriod,
  resolvePayrollPeriod,
} from './manufacturing-hrm-pay-cycle.util';
import {
  computePayrollNet,
  computeTds,
  monthlySalaryParts,
  prorateMonthly,
} from './manufacturing-hrm-payroll.util';
import {
  buildEmployeeIdCardVerifyUrl,
  signEmployeeIdCardVerify,
  verifyEmployeeIdCardToken,
} from './manufacturing-employee-id-card-token.util';
import { qrPngDataUrl } from './manufacturing-hrm-id-card-qr.util';
import { dbDateFromIstCalendar, istCalendarDate } from './manufacturing-date.util';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function resolvePayStructure(emp: {
  monthlySalary?: unknown;
  dailyWage?: unknown;
  wageType?: string | null;
  salaryBasic?: unknown;
  salaryHra?: unknown;
  salaryTa?: unknown;
  salaryDa?: unknown;
}) {
  const monthly = emp.monthlySalary != null ? Number(emp.monthlySalary) : null;
  const daily = emp.dailyWage != null ? Number(emp.dailyWage) : null;
  let basic = emp.salaryBasic != null && emp.salaryBasic !== '' ? Number(emp.salaryBasic) : null;
  let hra = emp.salaryHra != null && emp.salaryHra !== '' ? Number(emp.salaryHra) : null;
  let ta = emp.salaryTa != null && emp.salaryTa !== '' ? Number(emp.salaryTa) : null;
  let da = emp.salaryDa != null && emp.salaryDa !== '' ? Number(emp.salaryDa) : null;
  let inferred = false;
  if (monthly != null && monthly > 0) {
    const componentSum = (basic ?? 0) + (hra ?? 0) + (ta ?? 0) + (da ?? 0);
    if (componentSum <= 0) {
      basic = Math.round(monthly * 0.5);
      hra = Math.round(monthly * 0.25);
      ta = Math.round(monthly * 0.1);
      da = Math.max(0, monthly - basic - hra - ta);
      inferred = true;
    } else {
      basic = basic ?? 0;
      hra = hra ?? 0;
      ta = ta ?? 0;
      da = da ?? 0;
    }
  }
  return { monthly, daily, basic, hra, ta, da, inferred, wageType: emp.wageType ?? null };
}

function istPeriodRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59+05:30`);
  const msPerDay = 86400000;
  const days = Math.max(1, Math.floor((end.getTime() - start.getTime()) / msPerDay) + 1);
  return { start, end, days };
}

/** Prisma `@db.Date` range for IST calendar days (matches `dbDateFromIstCalendar` writes). */
function dbWorkDateRange(from: string, to: string) {
  return {
    gte: dbDateFromIstCalendar(from.slice(0, 10)),
    lte: dbDateFromIstCalendar(to.slice(0, 10)),
  };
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

function slugCode(name: string, max = 30) {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, max);
}

const DEFAULT_DEPARTMENTS = [
  { code: 'PRODUCTION', name: 'Production' },
  { code: 'PACKING', name: 'Packing' },
  { code: 'QC', name: 'Quality Control' },
  { code: 'STORE', name: 'Store & Inventory' },
  { code: 'SALES', name: 'Sales & Marketing' },
  { code: 'ACCOUNTS', name: 'Accounts & Finance' },
  { code: 'HR', name: 'Human Resources' },
  { code: 'LOGISTICS', name: 'Logistics & Dispatch' },
];

const DEFAULT_SHIFTS = [
  { code: 'GEN', name: 'General Shift', startTime: '09:00', endTime: '18:00', graceMinutes: 15 },
  { code: 'MORNING', name: 'Morning Shift', startTime: '06:00', endTime: '14:00', graceMinutes: 10 },
  { code: 'NIGHT', name: 'Night Shift', startTime: '22:00', endTime: '06:00', graceMinutes: 10 },
];

const employeeInclude = {
  departmentRel: { select: { id: true, code: true, name: true } },
  designationRel: { select: { id: true, code: true, name: true } },
  shift: { select: { id: true, code: true, name: true, startTime: true, endTime: true } },
  warehouseAssignments: {
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  },
  retailBranchStaff: {
    orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
    include: {
      retailBranch: { select: { id: true, code: true, name: true, status: true, city: true, state: true, locationNote: true } },
    },
  },
} satisfies Prisma.ManufactureEmployeeInclude;

function mapEmployee(
  e: Prisma.ManufactureEmployeeGetPayload<{ include: typeof employeeInclude }>,
  extras?: {
    legalEntityName?: string | null;
    facePhotoUrl?: string | null;
    faceEnrollmentStatus?: 'ACTIVE' | 'PENDING' | null;
    pendingFaceEnrollmentId?: string | null;
    profilePhotoUrl?: string | null;
  },
) {
  const retailStaff = e.retailBranchStaff?.[0];
  return {
    ...e,
    dailyWage: e.dailyWage != null ? Number(e.dailyWage) : null,
    monthlySalary: e.monthlySalary != null ? Number(e.monthlySalary) : null,
    departmentName: e.departmentRel?.name ?? e.department,
    designationName: e.designationRel?.name ?? e.designation,
    legalEntityName: extras?.legalEntityName ?? null,
    facePhotoUrl: extras?.facePhotoUrl ?? null,
    faceEnrollmentStatus: extras?.faceEnrollmentStatus ?? null,
    pendingFaceEnrollmentId: extras?.pendingFaceEnrollmentId ?? null,
    profilePhotoUrl: extras?.profilePhotoUrl ?? null,
    primaryRetailBranch: retailStaff?.retailBranch
      ? {
          id: retailStaff.retailBranch.id,
          code: retailStaff.retailBranch.code,
          name: retailStaff.retailBranch.name,
          city: retailStaff.retailBranch.city,
          state: retailStaff.retailBranch.state,
          locationNote: retailStaff.retailBranch.locationNote,
        }
      : null,
  };
}

@Injectable()
export class ManufacturingHrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly advanced: ManufacturingHrmAdvancedService,
    private readonly hrmTeam: ManufacturingHrmTeamService,
    private readonly warehouse: ManufacturingWarehouseService,
  ) {}

  private normalizeTenDigitMobile(raw?: string | null): string {
    return normalizeMobile10(raw);
  }

  /** Clear stale employee.userId when identity user is missing or mobile does not match. */
  private async resolveLinkedLoginUserId(
    tenantId: string,
    employeeId: string,
    userId: string | null | undefined,
    _mobile10: string,
  ): Promise<string | null> {
    if (!userId) return null;
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!user) {
      await this.prisma.manufactureEmployee.update({
        where: { id: employeeId },
        data: { userId: null },
      });
      return null;
    }
    return userId;
  }

  /** Keep identity User.mobile + default MPIN (last 4 digits) in sync when HRM changes phone. */
  private async syncEmployeeLoginMobile(
    tenantId: string,
    userId: string,
    mobileRaw: string | undefined,
    updatedBy?: string,
    priorEmployeeMobile10?: string,
  ): Promise<{ defaultMpin: string } | null> {
    const mobile10 = this.normalizeTenDigitMobile(mobileRaw);
    if (!/^[6-9]\d{9}$/.test(mobile10)) return null;
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!user) return null;

    const employeeMobileChanged =
      priorEmployeeMobile10 != null &&
      priorEmployeeMobile10 !== '' &&
      priorEmployeeMobile10 !== mobile10;
    const userMobileMatches = this.normalizeTenDigitMobile(user.mobile) === mobile10;
    if (userMobileMatches && !employeeMobileChanged) return null;

    if (!userMobileMatches) {
      const taken = await this.prisma.user.findFirst({
        where: { tenantId, mobile: mobile10, deletedAt: null, NOT: { id: userId } },
      });
      if (taken) {
        throw new ConflictException('This mobile is already used by another app login in your company');
      }
      const otherTenant = await this.prisma.user.findFirst({
        where: { mobile: mobile10, deletedAt: null, NOT: { tenantId } },
      });
      if (otherTenant) {
        throw new ConflictException('Mobile registered on another company account');
      }
    }

    const defaultMpin = mobile10.slice(-4);
    const mpinHash = await bcrypt.hash(defaultMpin, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(userMobileMatches ? {} : { mobile: mobile10 }),
        mpinHash,
        mpinMustChange: false,
        updatedBy,
      },
    });
    return { defaultMpin };
  }

  private async ensureDefaultMasters(tenantId: string) {
    const deptCount = await this.prisma.manufactureDepartment.count({ where: { tenantId } });
    if (deptCount === 0) {
      await this.prisma.manufactureDepartment.createMany({
        data: DEFAULT_DEPARTMENTS.map((d, i) => ({
          tenantId,
          code: d.code,
          name: d.name,
          sortOrder: i,
        })),
        skipDuplicates: true,
      });
    }
    const shiftCount = await this.prisma.manufactureShift.count({ where: { tenantId } });
    if (shiftCount === 0) {
      await this.prisma.manufactureShift.createMany({
        data: DEFAULT_SHIFTS.map((s) => ({ tenantId, ...s })),
        skipDuplicates: true,
      });
    }
    const desigCount = await this.prisma.manufactureDesignation.count({ where: { tenantId } });
    if (desigCount === 0) {
      await this.prisma.manufactureDesignation.createMany({
        data: [
          { tenantId, code: 'BRANCH_MGR', name: 'Branch Manager', sortOrder: 0 },
          { tenantId, code: 'COUNTER', name: 'Counter Sales', sortOrder: 1 },
          { tenantId, code: 'SALES_EXEC', name: 'Sales Executive', sortOrder: 2 },
        ],
        skipDuplicates: true,
      });
    }
  }

  // ─── Departments ───────────────────────────────────────────────────────────

  async listDepartments(tenantId: string, activeOnly = false) {
    await this.ensureDefaultMasters(tenantId);
    const departments = await this.prisma.manufactureDepartment.findMany({
      where: { tenantId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { employees: true } } },
    });
    return { departments };
  }

  async createDepartment(tenantId: string, dto: { name: string; code?: string; sortOrder?: number }) {
    const name = dto.name.trim();
    const code = (dto.code?.trim() || slugCode(name)).slice(0, 30);
    const existing = await this.prisma.manufactureDepartment.findFirst({
      where: { tenantId, code },
    });
    if (existing) throw new ConflictException('Department code already exists');
    const department = await this.prisma.manufactureDepartment.create({
      data: { tenantId, code, name, sortOrder: dto.sortOrder ?? 0 },
    });
    return { department };
  }

  async updateDepartment(
    tenantId: string,
    id: string,
    dto: { name?: string; code?: string; isActive?: boolean; sortOrder?: number },
  ) {
    const existing = await this.prisma.manufactureDepartment.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Department not found');
    if (dto.code && dto.code !== existing.code) {
      const clash = await this.prisma.manufactureDepartment.findFirst({
        where: { tenantId, code: dto.code, id: { not: id } },
      });
      if (clash) throw new ConflictException('Department code already exists');
    }
    const department = await this.prisma.manufactureDepartment.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        code: dto.code?.trim(),
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
    return { department };
  }

  async deleteDepartment(tenantId: string, id: string) {
    const existing = await this.prisma.manufactureDepartment.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Department not found');
    const empCount = await this.prisma.manufactureEmployee.count({
      where: { tenantId, departmentId: id },
    });
    if (empCount > 0) {
      await this.prisma.manufactureDepartment.update({ where: { id }, data: { isActive: false } });
      return { deleted: false, deactivated: true, message: 'Department deactivated (employees linked)' };
    }
    await this.prisma.manufactureDesignation.updateMany({
      where: { tenantId, departmentId: id },
      data: { departmentId: null },
    });
    await this.prisma.manufactureDepartment.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Designations ──────────────────────────────────────────────────────────

  async listDesignations(tenantId: string, departmentId?: string, activeOnly = false) {
    await this.ensureDefaultMasters(tenantId);
    const designations = await this.prisma.manufactureDesignation.findMany({
      where: {
        tenantId,
        ...(departmentId ? { departmentId } : {}),
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        department: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    });
    return { designations };
  }

  async createDesignation(
    tenantId: string,
    dto: { name: string; code?: string; departmentId?: string; sortOrder?: number },
  ) {
    const name = dto.name.trim();
    const code = (dto.code?.trim() || slugCode(name)).slice(0, 30);
    const existing = await this.prisma.manufactureDesignation.findFirst({
      where: { tenantId, code },
    });
    if (existing) throw new ConflictException('Designation code already exists');
    const designation = await this.prisma.manufactureDesignation.create({
      data: {
        tenantId,
        code,
        name,
        departmentId: dto.departmentId,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return { designation };
  }

  async updateDesignation(
    tenantId: string,
    id: string,
    dto: { name?: string; code?: string; departmentId?: string | null; isActive?: boolean; sortOrder?: number },
  ) {
    const existing = await this.prisma.manufactureDesignation.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Designation not found');
    const designation = await this.prisma.manufactureDesignation.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        code: dto.code?.trim(),
        departmentId: dto.departmentId,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
    return { designation };
  }

  async deleteDesignation(tenantId: string, id: string) {
    const existing = await this.prisma.manufactureDesignation.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Designation not found');
    const empCount = await this.prisma.manufactureEmployee.count({
      where: { tenantId, designationId: id },
    });
    if (empCount > 0) {
      await this.prisma.manufactureDesignation.update({ where: { id }, data: { isActive: false } });
      return { deleted: false, deactivated: true };
    }
    await this.prisma.manufactureDesignation.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Shifts ────────────────────────────────────────────────────────────────

  async listShifts(tenantId: string, activeOnly = false) {
    await this.ensureDefaultMasters(tenantId);
    const shifts = await this.prisma.manufactureShift.findMany({
      where: { tenantId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: { name: 'asc' },
      include: { _count: { select: { employees: true } } },
    });
    return { shifts };
  }

  async createShift(
    tenantId: string,
    dto: { name: string; code?: string; startTime: string; endTime: string; graceMinutes?: number },
  ) {
    const name = dto.name.trim();
    const code = (dto.code?.trim() || slugCode(name, 20)).slice(0, 20);
    const shift = await this.prisma.manufactureShift.create({
      data: {
        tenantId,
        code,
        name,
        startTime: dto.startTime,
        endTime: dto.endTime,
        graceMinutes: dto.graceMinutes ?? 0,
      },
    });
    return { shift };
  }

  async updateShift(
    tenantId: string,
    id: string,
    dto: Partial<{
      name: string;
      code: string;
      startTime: string;
      endTime: string;
      graceMinutes: number;
      isActive: boolean;
    }>,
  ) {
    const existing = await this.prisma.manufactureShift.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Shift not found');
    const shift = await this.prisma.manufactureShift.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        code: dto.code?.trim(),
        startTime: dto.startTime,
        endTime: dto.endTime,
        graceMinutes: dto.graceMinutes,
        isActive: dto.isActive,
      },
    });
    return { shift };
  }

  async deleteShift(tenantId: string, id: string) {
    const existing = await this.prisma.manufactureShift.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Shift not found');
    const empCount = await this.prisma.manufactureEmployee.count({ where: { tenantId, shiftId: id } });
    if (empCount > 0) {
      await this.prisma.manufactureShift.update({ where: { id }, data: { isActive: false } });
      return { deleted: false, deactivated: true };
    }
    await this.prisma.manufactureShift.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Employees ─────────────────────────────────────────────────────────────

  async listEmployees(
    tenantId: string,
    activeOnly = true,
    filters?: {
      departmentId?: string;
      employeeType?: string;
      fieldOnly?: boolean;
      legalEntityId?: string;
      workPlacement?: string;
      retailBranchId?: string;
      /** branch = outlet staff; company = not assigned to any retail outlet */
      workforceScope?: 'branch' | 'company';
    },
  ) {
    let warehouseIdsForEntity: string[] = [];
    if (filters?.legalEntityId) {
      const rows = await this.prisma.warehouse.findMany({
        where: { tenantId, legalEntityId: filters.legalEntityId, deletedAt: null },
        select: { id: true },
      });
      warehouseIdsForEntity = rows.map((r) => r.id);
    }

    const employees = await this.prisma.manufactureEmployee.findMany({
      where: {
        tenantId,
        ...(activeOnly ? { isActive: true } : {}),
        ...(filters?.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters?.employeeType ? { employeeType: filters.employeeType as ManufactureEmployeeType } : {}),
        ...(filters?.fieldOnly ? { isFieldStaff: true } : {}),
        ...(filters?.workPlacement ? { workPlacement: filters.workPlacement } : {}),
        ...(filters?.retailBranchId
          ? {
              retailBranchStaff: {
                some: {
                  retailBranchId: filters.retailBranchId,
                  approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
                },
              },
            }
          : {}),
        ...(filters?.workforceScope === 'branch'
          ? {
              retailBranchStaff: {
                some: {
                  approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
                  ...(filters.retailBranchId ? { retailBranchId: filters.retailBranchId } : {}),
                },
              },
            }
          : {}),
        ...(filters?.workforceScope === 'company'
          ? {
              NOT: {
                retailBranchStaff: {
                  some: { approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
                },
              },
            }
          : {}),
        ...(filters?.legalEntityId
          ? {
              OR: [
                { legalEntityId: filters.legalEntityId },
                ...(warehouseIdsForEntity.length
                  ? [{ warehouseAssignments: { some: { warehouseId: { in: warehouseIdsForEntity } } } }]
                  : []),
              ],
            }
          : {}),
      },
      orderBy: { fullName: 'asc' },
      include: employeeInclude,
    });

    const employeeIds = employees.map((e) => e.id);
    const faceRows = employeeIds.length
      ? await this.prisma.manufactureEmployeeFaceEnrollment.findMany({
          where: {
            tenantId,
            employeeId: { in: employeeIds },
            status: {
              in: [ManufactureFaceEnrollmentStatus.ACTIVE, ManufactureFaceEnrollmentStatus.PENDING],
            },
          },
          orderBy: [{ enrolledAt: 'desc' }, { createdAt: 'desc' }],
          select: { id: true, employeeId: true, photoUrl: true, status: true },
        })
      : [];
    const faceByEmployee = new Map<string, string>();
    const faceStatusByEmployee = new Map<string, 'ACTIVE' | 'PENDING'>();
    const pendingEnrollmentByEmployee = new Map<string, string>();
    for (const row of faceRows) {
      const st = row.status as 'ACTIVE' | 'PENDING';
      if (st === 'ACTIVE' && !faceByEmployee.has(row.employeeId) && row.photoUrl) {
        faceByEmployee.set(row.employeeId, row.photoUrl);
        faceStatusByEmployee.set(row.employeeId, 'ACTIVE');
      } else if (st === 'PENDING' && !faceStatusByEmployee.has(row.employeeId)) {
        faceStatusByEmployee.set(row.employeeId, 'PENDING');
        pendingEnrollmentByEmployee.set(row.employeeId, row.id);
        if (row.photoUrl && !faceByEmployee.has(row.employeeId)) {
          faceByEmployee.set(row.employeeId, row.photoUrl);
        }
      }
    }

    const entityIds = [...new Set(employees.map((e) => e.legalEntityId).filter(Boolean))] as string[];
    const entities = entityIds.length
      ? await this.prisma.legalEntity.findMany({
          where: { tenantId, id: { in: entityIds } },
          select: { id: true, legalName: true },
        })
      : [];
    const entityMap = new Map(entities.map((ent) => [ent.id, ent.legalName]));

    const profileByEmployee = new Map<string, string>();
    if (employeeIds.length > 0) {
      const photoDocs = await this.prisma.manufactureEmployeeDocument.findMany({
        where: {
          tenantId,
          employeeId: { in: employeeIds },
          docType: ManufactureEmployeeDocType.PHOTO,
        },
        orderBy: { createdAt: 'desc' },
        select: { employeeId: true, fileUrl: true },
      });
      for (const d of photoDocs) {
        if (!profileByEmployee.has(d.employeeId)) profileByEmployee.set(d.employeeId, d.fileUrl);
      }
    }

    return {
      employees: employees.map((e) =>
        mapEmployee(e, {
          legalEntityName: e.legalEntityId ? entityMap.get(e.legalEntityId) ?? null : null,
          facePhotoUrl: faceByEmployee.get(e.id) ?? null,
          faceEnrollmentStatus: faceStatusByEmployee.get(e.id) ?? null,
          pendingFaceEnrollmentId: pendingEnrollmentByEmployee.get(e.id) ?? null,
          profilePhotoUrl: profileByEmployee.get(e.id) ?? null,
        }),
      ),
    };
  }

  async getEmployee(tenantId: string, id: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id, tenantId },
      include: {
        ...employeeInclude,
        documents: { orderBy: { createdAt: 'desc' } },
        experiences: { orderBy: { fromDate: 'desc' } },
        advances: { orderBy: { advanceDate: 'desc' }, take: 20 },
        deductions: { where: { isRecovered: false }, orderBy: { deductionDate: 'desc' }, take: 20 },
        leaveBalances: {
          where: { year: new Date().getFullYear() },
          include: { leaveType: { select: { code: true, name: true } } },
        },
      },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const faceRow = await this.prisma.manufactureEmployeeFaceEnrollment.findFirst({
      where: {
        tenantId,
        employeeId: id,
        status: {
          in: [ManufactureFaceEnrollmentStatus.ACTIVE, ManufactureFaceEnrollmentStatus.PENDING],
        },
      },
      orderBy: [{ enrolledAt: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, photoUrl: true, status: true },
    });
    let legalEntityName: string | null = null;
    if (employee.legalEntityId) {
      const ent = await this.prisma.legalEntity.findFirst({
        where: { tenantId, id: employee.legalEntityId },
        select: { legalName: true },
      });
      legalEntityName = ent?.legalName ?? null;
    }
    const mapped = mapEmployee(employee, {
      legalEntityName,
      facePhotoUrl: faceRow?.photoUrl ?? null,
      faceEnrollmentStatus:
        faceRow?.status === ManufactureFaceEnrollmentStatus.ACTIVE ||
        faceRow?.status === ManufactureFaceEnrollmentStatus.PENDING
          ? (faceRow.status as 'ACTIVE' | 'PENDING')
          : null,
      pendingFaceEnrollmentId:
        faceRow?.status === ManufactureFaceEnrollmentStatus.PENDING ? faceRow.id : null,
      profilePhotoUrl: profilePhotoUrlFromDocuments(employee.documents),
    });
    const monthTo = istCalendarDate();
    const monthFrom = `${monthTo.slice(0, 7)}-01`;
    const attendanceMonth = await this.employeeAttendancePayStats(tenantId, id, monthFrom, monthTo);
    const preview = await this.payrollPreview(tenantId, monthFrom, monthTo, { employeeId: id });
    const payrollLine = preview.lines[0] ?? null;
    const payStructure = resolvePayStructure(employee);
    const paidDays = attendanceMonth.paidDays;
    const payrollNet = payrollLine?.netPay ?? 0;
    const usePayrollLine = Boolean(payrollLine && payrollNet > 0 && paidDays > 0);
    let monthNetPay = payrollNet;
    let monthGross = payrollLine
      ? round2(payrollLine.baseAmount + payrollLine.incentives + (payrollLine.branchIncentive ?? 0))
      : 0;
    let monthPayEstimate = !usePayrollLine;
    if (!usePayrollLine && paidDays > 0) {
      if (payStructure.monthly != null && payStructure.monthly > 0) {
        monthGross = round2((payStructure.monthly / 30) * paidDays);
        const tdsPct = employee.tdsRatePct != null ? Number(employee.tdsRatePct) : 0;
        monthNetPay = round2(monthGross * (1 - tdsPct / 100));
      } else if (payStructure.daily != null && payStructure.daily > 0) {
        monthGross = round2(payStructure.daily * paidDays);
        monthNetPay = monthGross;
      }
    } else if (!usePayrollLine) {
      monthNetPay = 0;
      monthGross = 0;
    }
    const structureForUi = payrollLine
      ? {
          ...payStructure,
          basic: payrollLine.salaryBasic ?? payrollLine.baseAmount ?? payStructure.basic,
          hra: payrollLine.salaryHra ?? payStructure.hra,
          ta: payrollLine.salaryTa ?? payStructure.ta,
          da: payrollLine.salaryDa ?? payStructure.da,
          inferred: false,
        }
      : payStructure;
    const advanceOutstandingTotal = round2(
      employee.advances.reduce(
        (s, a) => s + Math.max(0, Number(a.amount) - Number(a.recoveredAmount)),
        0,
      ),
    );
    const pendingOtherDeductionsTotal = round2(
      employee.deductions.reduce(
        (s, d) => s + Math.max(0, Number(d.amount) - Number(d.recoveredAmount)),
        0,
      ),
    );
    return {
      employee: {
        ...mapped,
        payStructure: structureForUi,
        attendanceMonth: {
          from: monthFrom,
          to: monthTo,
          ...attendanceMonth,
        },
        monthEarnings: {
          from: monthFrom,
          to: monthTo,
          periodDays: preview.periodDays,
          netPay: monthNetPay,
          grossEarned: monthGross,
          tds: payrollLine?.tdsDeduction ?? 0,
          incentives: round2((payrollLine?.incentives ?? 0) + (payrollLine?.branchIncentive ?? 0)),
          deductions: payrollLine?.deductions ?? 0,
          pfDeduction: payrollLine?.pfDeduction ?? 0,
          esiDeduction: payrollLine?.esiDeduction ?? 0,
          fineDeduction: payrollLine?.fineDeduction ?? 0,
          advanceRecovery: payrollLine?.advanceRecovery ?? 0,
          advanceInterest: payrollLine?.advanceInterest ?? 0,
          advanceOutstanding:
            (payrollLine?.advanceOutstanding ?? 0) > 0
              ? payrollLine!.advanceOutstanding
              : advanceOutstandingTotal,
          otherDeduction: payrollLine?.otherDeduction ?? 0,
          paidDays,
          isEstimate: monthPayEstimate,
        },
        documents: employee.documents,
        experiences: employee.experiences,
        advances: employee.advances.map((a) => ({
          ...a,
          amount: Number(a.amount),
          recoveredAmount: Number(a.recoveredAmount),
        })),
        deductions: employee.deductions.map((d) => ({
          ...d,
          amount: Number(d.amount),
          recoveredAmount: Number(d.recoveredAmount ?? 0),
        })),
        payLedger: {
          pfEnabled: employee.pfEnabled,
          esiEnabled: employee.esiEnabled,
          advanceOutstanding: advanceOutstandingTotal,
          pendingOtherDeductions: pendingOtherDeductionsTotal,
        },
        leaveBalances: employee.leaveBalances.map((b) => ({
          ...b,
          allotted: Number(b.allotted),
          used: Number(b.used),
          remaining: Number(b.remaining),
        })),
        documentChecklist: buildDocumentChecklist(employee.documents),
      },
    };
  }

  async createEmployee(tenantId: string, dto: EmployeeInputDto, createdBy?: string) {
    let partnerAlso: string | null = null;
    if (dto.mobile?.trim()) {
      const check = await assertEmployeeMobileAvailable(this.prisma, tenantId, dto.mobile, {
        forLogin: Boolean(dto.roleCode?.trim()?.startsWith('MFG_')),
      });
      partnerAlso = check.partnerAlso;
      if (check.mobile10) dto = { ...dto, mobile: check.mobile10 };
    }

    const employeeCode = await allocateUniqueEntityCode(
      async (code) => {
        const row = await this.prisma.manufactureEmployee.findFirst({
          where: { tenantId, employeeCode: code },
          select: { id: true },
        });
        return Boolean(row);
      },
      'EMP',
      dto.fullName?.trim() || dto.mobile?.trim() || 'STAFF',
    );
    const dept = dto.departmentId
      ? await this.prisma.manufactureDepartment.findFirst({ where: { id: dto.departmentId, tenantId } })
      : null;
    const desig = dto.designationId
      ? await this.prisma.manufactureDesignation.findFirst({ where: { id: dto.designationId, tenantId } })
      : null;
    const employee = await this.prisma.manufactureEmployee.create({
      data: this.employeeData(tenantId, employeeCode, dto, dept?.name, desig?.name, createdBy),
      include: employeeInclude,
    });
    await this.advanced.initEmployeeLeaveBalances(tenantId, employee.id);

    let loginProvision: Record<string, unknown> | null = null;
    const roleForCreate = dto.roleCode?.trim() || '';
    const wantsCreateLogin =
      dto.enableLoginAccess !== false && Boolean(roleForCreate && roleForCreate.startsWith('MFG_'));
    if (wantsCreateLogin && dto.mobile?.trim()) {
      const mobile = this.normalizeTenDigitMobile(dto.mobile);
      if (/^[6-9]\d{9}$/.test(mobile)) {
        try {
          loginProvision = await this.hrmTeam.inviteEmployeeUser(
            tenantId,
            employee.id,
            {
              email: dto.email?.trim() || undefined,
              mobile,
              roleCode: roleForCreate,
            },
            createdBy,
          );
        } catch (err) {
          loginProvision = {
            error: err instanceof Error ? err.message : 'Could not provision login',
          };
        }
      }
    }

    if (dto.warehouseAssignments?.length) {
      await this.warehouse.setEmployeeWarehouses(
        tenantId,
        employee.id,
        dto.warehouseAssignments,
        createdBy,
      );
    }

    const withUser = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employee.id },
      select: { userId: true },
    });
    if (withUser?.userId) {
      await syncUserOrgFromEmployee(this.prisma, tenantId, employee.id);
    }

    const refreshed = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employee.id },
      include: employeeInclude,
    });

    const out: Record<string, unknown> = { employee: mapEmployee(refreshed ?? employee), loginProvision };
    if (partnerAlso) {
      out.mobileNote = `Same mobile is also on dealer/customer "${partnerAlso}" — OK for one person (staff + customer).`;
    }
    return out;
  }

  async getMyEmployee(tenantId: string, userId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      include: {
        ...employeeInclude,
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!employee) throw new NotFoundException('No employee profile linked to your login');
    const docs = employee.documents ?? [];
    const profilePhotoUrl = profilePhotoUrlFromDocuments(docs);
    const { documents: _omitDocs, ...employeeCore } = employee;
    const today = new Date();
    const monthFrom = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
    const monthTo = today.toISOString().slice(0, 10);
    const attendanceMonth = await this.employeeAttendancePayStats(
      tenantId,
      employee.id,
      monthFrom,
      monthTo,
    );
    const retailStaff = employee.retailBranchStaff?.[0];
    return {
      employee: {
        ...mapEmployee(employeeCore, { facePhotoUrl: null }),
        profilePhotoUrl,
        mobile: employee.mobile ?? null,
        aadhaarMasked: maskAadhaar(employee.aadhaarNo),
        panMasked: maskPan(employee.panNo),
        bankMasked: maskBankAccount(employee.bankAccountNo),
        bankName: employee.bankName ?? null,
        bankIfsc: employee.bankIfsc ?? null,
        agreementNotice: agreementExpiryNoticeForEmployee(employee.agreementEndDate),
        branchStaffRole: retailStaff?.staffRole ?? null,
        attendanceMonth: {
          from: monthFrom,
          to: monthTo,
          ...attendanceMonth,
        },
        documentChecklist: buildDocumentChecklist(docs).filter((c) => !c.employeeAppHidden),
        kycDocuments: documentsForEmployeeMobileApp(docs),
      },
    };
  }

  async addMyDocument(
    tenantId: string,
    userId: string,
    dto: { docType: string; title: string; fileUrl: string; fileName?: string; expiresAt?: string },
  ) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const docType = dto.docType as ManufactureEmployeeDocType;
    if (!MOBILE_EMPLOYEE_DOC_TYPES.has(docType)) {
      throw new BadRequestException('This document type cannot be uploaded from the mobile app');
    }
    if (docType === ManufactureEmployeeDocType.AGREEMENT) {
      throw new BadRequestException('Employment agreement is managed by HR');
    }
    return this.addDocument(tenantId, employee.id, dto, userId);
  }

  async deleteMyDocument(tenantId: string, userId: string, docId: string) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const doc = await this.prisma.manufactureEmployeeDocument.findFirst({
      where: { id: docId, tenantId, employeeId: employee.id },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!MOBILE_EMPLOYEE_DOC_TYPES.has(doc.docType)) {
      throw new BadRequestException('Cannot remove this document from mobile');
    }
    if (doc.docType === ManufactureEmployeeDocType.AGREEMENT) {
      throw new BadRequestException('Employment agreement is managed by HR');
    }
    return this.deleteDocument(tenantId, employee.id, docId);
  }

  async getMyDocument(tenantId: string, userId: string, docId: string) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const doc = await this.prisma.manufactureEmployeeDocument.findFirst({
      where: { id: docId, tenantId, employeeId: employee.id },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!MOBILE_EMPLOYEE_DOC_TYPES.has(doc.docType)) {
      throw new NotFoundException('Document not found');
    }
    return {
      document: {
        id: doc.id,
        docType: doc.docType,
        title: doc.title,
        fileUrl: doc.fileUrl,
        fileName: doc.fileName ?? null,
      },
    };
  }

  async streamMyDocumentFile(tenantId: string, userId: string, docId: string) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const doc = await this.prisma.manufactureEmployeeDocument.findFirst({
      where: { id: docId, tenantId, employeeId: employee.id },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!MOBILE_EMPLOYEE_DOC_TYPES.has(doc.docType)) {
      throw new NotFoundException('Document not found');
    }
    const stream = openEmployeeDocumentReadStream(doc.fileUrl);
    if (!stream) throw new NotFoundException('Document file missing on server');
    return {
      stream,
      mime: mimeForEmployeeDocument(doc.fileName, doc.fileUrl),
      fileName: doc.fileName?.trim() || 'document',
    };
  }

  private async attendanceStatsFromPunches(
    tenantId: string,
    employeeId: string,
    from: string,
    to: string,
  ) {
    const fromCal = from.slice(0, 10);
    const toCal = to.slice(0, 10);
    const { start, end } = istPeriodRange(fromCal, toCal);
    const punches = await this.prisma.manufactureAttendancePunch.findMany({
      where: {
        tenantId,
        employeeId,
        punchedAt: { gte: start, lte: end },
        punchType: { in: ['CHECK_IN', 'CHECK_OUT'] },
      },
      orderBy: { punchedAt: 'asc' },
    });
    if (punches.length === 0) return null;

    const byDay = new Map<string, typeof punches>();
    for (const p of punches) {
      const day = istCalendarDate(p.punchedAt);
      if (day < fromCal || day > toCal) continue;
      const list = byDay.get(day) ?? [];
      list.push(p);
      byDay.set(day, list);
    }
    if (byDay.size === 0) return null;

    let fullDays = 0;
    let halfDays = 0;
    let lastCheckIn: string | null = null;
    let lastCheckOut: string | null = null;
    const sortedDays = [...byDay.keys()].sort((a, b) => b.localeCompare(a));
    for (const day of sortedDays) {
      const dayPunches = byDay.get(day)!;
      const checkIn = dayPunches.find((p) => p.punchType === 'CHECK_IN');
      const checkOut = [...dayPunches].reverse().find((p) => p.punchType === 'CHECK_OUT');
      if (checkIn && !lastCheckIn) lastCheckIn = checkIn.punchedAt.toISOString();
      if (checkOut && !lastCheckOut) lastCheckOut = checkOut.punchedAt.toISOString();
      if (!checkIn) continue;
      if (!checkOut) {
        fullDays += 1;
        continue;
      }
      const hours = (checkOut.punchedAt.getTime() - checkIn.punchedAt.getTime()) / 3_600_000;
      if (hours >= 7) fullDays += 1;
      else if (hours >= 4) halfDays += 1;
    }
    const paidDays = round2(fullDays + halfDays * 0.5);
    return {
      fullDays,
      halfDays,
      leaveDays: 0,
      absentDays: 0,
      paidDays,
      lastCheckIn,
      lastCheckOut,
    };
  }

  private async employeeAttendancePayStats(
    tenantId: string,
    employeeId: string,
    from: string,
    to: string,
  ) {
    const rows = await this.prisma.manufactureEmployeeAttendance.findMany({
      where: { tenantId, employeeId, workDate: dbWorkDateRange(from, to) },
      orderBy: { workDate: 'desc' },
    });
    let fullDays = 0;
    let halfDays = 0;
    let leaveDays = 0;
    let absentDays = 0;
    let lastCheckIn: string | null = null;
    let lastCheckOut: string | null = null;
    for (const a of rows) {
      if (a.status === ManufactureAttendanceStatus.HALF_DAY) halfDays += 1;
      else if (
        a.status === ManufactureAttendanceStatus.PRESENT ||
        a.status === ManufactureAttendanceStatus.ON_DUTY
      ) {
        fullDays += 1;
      } else if (a.status === ManufactureAttendanceStatus.LEAVE) leaveDays += 1;
      else if (a.status === ManufactureAttendanceStatus.ABSENT) absentDays += 1;
      if (!lastCheckIn && a.checkIn) lastCheckIn = a.checkIn.toISOString();
      if (!lastCheckOut && a.checkOut) lastCheckOut = a.checkOut.toISOString();
    }
    let paidDays = round2(fullDays + halfDays * 0.5);
    if (paidDays === 0) {
      const fromPunches = await this.attendanceStatsFromPunches(tenantId, employeeId, from, to);
      if (fromPunches && fromPunches.paidDays > 0) {
        return fromPunches;
      }
    }
    return { fullDays, halfDays, leaveDays, absentDays, paidDays, lastCheckIn, lastCheckOut };
  }

  async getMyCompensation(
    tenantId: string,
    userId: string,
    from: string,
    to: string,
    retailBranchId?: string,
  ) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const preview = await this.payrollPreview(tenantId, from, to);
    const payrollLine = preview.lines.find((l) => l.employeeId === employee.id) ?? null;
    const attendanceStats = await this.employeeAttendancePayStats(tenantId, employee.id, from, to);

    let branchPayRules: {
      workStart?: string;
      workEnd?: string;
      halfDayHours?: number;
      fullDayHours?: number;
    } | null = null;
    if (retailBranchId) {
      const branch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: retailBranchId, tenantId },
        select: { branchProfile: true },
      });
      const profile = parseBranchProfile(branch?.branchProfile);
      branchPayRules = {
        workStart: profile.branchWorkStart,
        workEnd: profile.branchWorkEnd,
        halfDayHours: profile.branchHalfDayHours,
        fullDayHours: profile.branchFullDayHours,
      };
    }

    let incentive: {
      periodMonth: string;
      netIncentive: number;
      grossIncentive: number;
      salesIncentive: number;
      itemIncentive: number;
      staffRole: string;
      status: string;
      branchTotalSales: number;
    } | null = null;

    if (retailBranchId) {
      const run = await this.prisma.manufactureRetailBranchIncentiveRun.findFirst({
        where: { tenantId, retailBranchId },
        orderBy: { periodMonth: 'desc' },
        include: {
          lines: { where: { employeeId: employee.id }, take: 1 },
        },
      });
      const line = run?.lines[0];
      if (run && line) {
        incentive = {
          periodMonth: run.periodMonth.toISOString().slice(0, 7),
          netIncentive: Number(line.netIncentive),
          grossIncentive: Number(line.grossIncentive),
          salesIncentive: Number(line.salesIncentive),
          itemIncentive: Number(line.itemIncentive),
          staffRole: line.staffRole,
          status: run.status,
          branchTotalSales: Number(run.totalSales),
        };
      }
    }

    return {
      from,
      to,
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        employeeCode: employee.employeeCode,
        monthlySalary: employee.monthlySalary != null ? Number(employee.monthlySalary) : null,
        wageType: employee.wageType,
      },
      payroll: payrollLine,
      incentive,
      branchPayRules,
      attendance: attendanceStats,
      summary: {
        baseAmount: payrollLine?.baseAmount ?? 0,
        salaryBasic: payrollLine?.salaryBasic ?? payrollLine?.baseAmount ?? 0,
        salaryHra: payrollLine?.salaryHra ?? 0,
        salaryTa: payrollLine?.salaryTa ?? 0,
        salaryDa: payrollLine?.salaryDa ?? 0,
        branchIncentive: payrollLine?.branchIncentive ?? 0,
        tdsDeduction: payrollLine?.tdsDeduction ?? 0,
        incentives: (payrollLine?.incentives ?? 0) + (incentive?.netIncentive ?? 0),
        deductions: payrollLine?.deductions ?? 0,
        netPay: payrollLine?.netPay ?? 0,
        daysPresent: payrollLine?.daysPresent ?? attendanceStats.paidDays,
        fullDays: attendanceStats.fullDays,
        halfDays: attendanceStats.halfDays,
        leaveDays: attendanceStats.leaveDays,
        absentDays: attendanceStats.absentDays,
        lastCheckIn: attendanceStats.lastCheckIn,
        lastCheckOut: attendanceStats.lastCheckOut,
      },
    };
  }

  async updateEmployee(
    tenantId: string,
    id: string,
    dto: Partial<EmployeeInputDto> & { isActive?: boolean },
    updatedBy?: string,
  ) {
    const existing = await this.prisma.manufactureEmployee.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Employee not found');

    let partnerAlso: string | null = null;
    if (dto.mobile !== undefined && dto.mobile?.trim()) {
      const roleForCheck =
        dto.roleCode?.trim() || existing.roleCode?.trim() || '';
      const check = await assertEmployeeMobileAvailable(this.prisma, tenantId, dto.mobile, {
        employeeId: id,
        userId: existing.userId ?? undefined,
        forLogin: Boolean(roleForCheck.startsWith('MFG_')),
      });
      partnerAlso = check.partnerAlso;
      dto = { ...dto, mobile: check.mobile10 };
    }

    let deptName: string | undefined;
    let desigName: string | undefined;
    if (dto.departmentId) {
      const d = await this.prisma.manufactureDepartment.findFirst({ where: { id: dto.departmentId, tenantId } });
      deptName = d?.name;
    }
    if (dto.designationId) {
      const d = await this.prisma.manufactureDesignation.findFirst({ where: { id: dto.designationId, tenantId } });
      desigName = d?.name;
    }
    const employee = await this.prisma.manufactureEmployee.update({
      where: { id },
      data: {
        fullName: dto.fullName?.trim(),
        mobile: dto.mobile?.trim(),
        email: dto.email?.trim().toLowerCase(),
        designation: dto.designation?.trim() ?? desigName ?? undefined,
        department: dto.department?.trim() ?? deptName ?? undefined,
        departmentId: dto.departmentId,
        designationId: dto.designationId,
        shiftId: dto.shiftId,
        roleCode: dto.roleCode?.trim(),
        userId: dto.userId,
        workPlacement: dto.workPlacement?.trim(),
        legalEntityId: dto.legalEntityId,
        employeeType: dto.employeeType as ManufactureEmployeeType | undefined,
        wageType: dto.wageType as ManufactureWageType | undefined,
        dailyWage: dto.dailyWage,
        monthlySalary: dto.monthlySalary,
        salaryBasic: dto.salaryBasic,
        salaryHra: dto.salaryHra,
        salaryTa: dto.salaryTa,
        salaryDa: dto.salaryDa,
        tdsRatePct: dto.tdsRatePct,
        incentiveEligible: dto.incentiveEligible,
        incentivePaySeparately: dto.incentivePaySeparately,
        isFieldStaff: dto.isFieldStaff,
        workLocation: dto.workLocation?.trim(),
        territory: dto.territory?.trim(),
        address: dto.address?.trim(),
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        panNo: dto.panNo?.trim().toUpperCase(),
        aadhaarNo: dto.aadhaarNo?.trim(),
        bankName: dto.bankName?.trim(),
        bankAccountNo: dto.bankAccountNo?.trim(),
        bankIfsc: dto.bankIfsc?.trim().toUpperCase(),
        noticePeriodDays: dto.noticePeriodDays,
        probationEndDate: dto.probationEndDate ? new Date(dto.probationEndDate) : undefined,
        agreementStartDate: dto.agreementStartDate ? new Date(dto.agreementStartDate) : undefined,
        agreementEndDate: dto.agreementEndDate ? new Date(dto.agreementEndDate) : undefined,
        pfEnabled: dto.pfEnabled,
        esiEnabled: dto.esiEnabled,
        emergencyContact: dto.emergencyContact?.trim(),
        emergencyMobile: dto.emergencyMobile?.trim(),
        joinedAt: dto.joinedAt ? new Date(dto.joinedAt) : undefined,
        resignedAt: dto.resignedAt ? new Date(dto.resignedAt) : undefined,
        lastWorkingDate: dto.lastWorkingDate ? new Date(dto.lastWorkingDate) : undefined,
        isActive: dto.isActive,
      },
      include: employeeInclude,
    });

    if (dto.warehouseAssignments) {
      await this.warehouse.setEmployeeWarehouses(tenantId, id, dto.warehouseAssignments);
    }

    const mobileForLogin = this.normalizeTenDigitMobile(
      dto.mobile?.trim() || employee.mobile?.trim(),
    );
    const roleForLogin =
      dto.roleCode?.trim() || employee.roleCode?.trim() || '';
    const wantsLoginRole = Boolean(roleForLogin && roleForLogin.startsWith('MFG_'));
    const wantsLogin = dto.enableLoginAccess !== false && wantsLoginRole;

    let loginUserId = employee.userId ?? existing.userId;
    if (!loginUserId && wantsLogin && mobileForLogin.length === 10) {
      await assertEmployeeMobileAvailable(this.prisma, tenantId, mobileForLogin, {
        employeeId: id,
        forLogin: true,
      });
      const reclaimed = await this.hrmTeam.findLoginUserForEmployee(
        tenantId,
        { id, userId: employee.userId, email: employee.email },
        mobileForLogin,
        dto.email?.trim() || employee.email?.trim() || undefined,
      );
      if (reclaimed) {
        loginUserId = reclaimed.id;
        await this.prisma.manufactureEmployee.update({
          where: { id },
          data: { userId: reclaimed.id },
        });
      }
    }

    const priorEmployeeMobile10 = this.normalizeTenDigitMobile(existing.mobile);
    let loginMpinHint: string | undefined;
    if (loginUserId && dto.mobile !== undefined && mobileForLogin.length === 10) {
      const syncResult = await this.syncEmployeeLoginMobile(
        tenantId,
        loginUserId,
        dto.mobile?.trim(),
        updatedBy,
        priorEmployeeMobile10,
      );
      loginMpinHint = syncResult?.defaultMpin;
    }

    if (dto.roleCode?.trim() && loginUserId && dto.roleCode.trim() !== existing.roleCode) {
      await this.hrmTeam.syncUserRole(tenantId, loginUserId, dto.roleCode.trim(), undefined);
    }

    if (loginUserId) {
      await syncUserOrgFromEmployee(this.prisma, tenantId, id);
    }

    let loginProvision: Record<string, unknown> | null = null;
    const linkedUserId = await this.resolveLinkedLoginUserId(
      tenantId,
      id,
      loginUserId,
      mobileForLogin,
    );

    if (linkedUserId && mobileForLogin.length === 10) {
      loginProvision = {
        message: loginMpinHint
          ? `App login updated — MPIN is last 4 digits of mobile (${loginMpinHint})`
          : 'App login updated for this employee',
        ...(loginMpinHint ? { defaultMpin: loginMpinHint } : {}),
      };
    } else if (wantsLogin && mobileForLogin.length === 10 && !linkedUserId) {
      try {
        loginProvision = await this.hrmTeam.inviteEmployeeUser(
          tenantId,
          id,
          {
            email: dto.email?.trim() || employee.email?.trim() || undefined,
            mobile: mobileForLogin,
            roleCode: roleForLogin,
          },
          updatedBy,
        );
      } catch (err) {
        loginProvision = {
          error: err instanceof Error ? err.message : 'Could not provision mobile login',
        };
      }
    }

    const refreshed = dto.warehouseAssignments
      ? await this.prisma.manufactureEmployee.findFirst({
          where: { id },
          include: employeeInclude,
        })
      : await this.prisma.manufactureEmployee.findFirst({
          where: { id },
          include: employeeInclude,
        });

    return {
      employee: mapEmployee(refreshed ?? employee),
      ...(loginProvision ? { loginProvision } : {}),
      ...(partnerAlso
        ? {
            mobileNote: `Same mobile is also on dealer/customer "${partnerAlso}" — OK for one person (staff + customer).`,
          }
        : {}),
    };
  }

  async deleteEmployee(tenantId: string, id: string) {
    const existing = await this.prisma.manufactureEmployee.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Employee not found');
    const payrollCount = await this.prisma.manufacturePayrollLine.count({ where: { employeeId: id } });
    const expenseCount = await this.prisma.manufactureExpense.count({ where: { employeeId: id } });
    if (payrollCount > 0 || expenseCount > 0) {
      await this.prisma.manufactureEmployee.update({ where: { id }, data: { isActive: false } });
      return { deleted: false, deactivated: true };
    }
    await this.prisma.manufactureEmployee.delete({ where: { id } });
    return { deleted: true };
  }

  private employeeData(
    tenantId: string,
    employeeCode: string,
    dto: EmployeeInputDto,
    deptName?: string | null,
    desigName?: string | null,
    createdBy?: string,
  ): Prisma.ManufactureEmployeeCreateInput {
    return {
      tenantId,
      employeeCode,
      fullName: dto.fullName.trim(),
      mobile: dto.mobile?.trim(),
      email: dto.email?.trim().toLowerCase(),
      designation: dto.designation?.trim() ?? desigName ?? undefined,
      department: dto.department?.trim() ?? deptName ?? undefined,
      departmentRel: dto.departmentId ? { connect: { id: dto.departmentId } } : undefined,
      designationRel: dto.designationId ? { connect: { id: dto.designationId } } : undefined,
      shift: dto.shiftId ? { connect: { id: dto.shiftId } } : undefined,
      roleCode: dto.roleCode?.trim(),
      userId: dto.userId,
      workPlacement: dto.workPlacement?.trim() || undefined,
      legalEntityId: dto.legalEntityId || undefined,
      employeeType: (dto.employeeType as ManufactureEmployeeType) ?? ManufactureEmployeeType.PERMANENT,
      wageType: (dto.wageType as ManufactureWageType) ?? ManufactureWageType.MONTHLY,
      dailyWage: dto.dailyWage,
      monthlySalary: dto.monthlySalary,
      salaryBasic: dto.salaryBasic,
      salaryHra: dto.salaryHra,
      salaryTa: dto.salaryTa,
      salaryDa: dto.salaryDa,
      tdsRatePct: dto.tdsRatePct ?? 0,
      incentiveEligible: dto.incentiveEligible ?? true,
      incentivePaySeparately: dto.incentivePaySeparately ?? false,
      isFieldStaff: dto.isFieldStaff ?? false,
      workLocation: dto.workLocation?.trim(),
      territory: dto.territory?.trim(),
      address: dto.address?.trim(),
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      panNo: dto.panNo?.trim().toUpperCase(),
      aadhaarNo: dto.aadhaarNo?.trim(),
      bankName: dto.bankName?.trim(),
      bankAccountNo: dto.bankAccountNo?.trim(),
      bankIfsc: dto.bankIfsc?.trim().toUpperCase(),
      noticePeriodDays: dto.noticePeriodDays,
      probationEndDate: dto.probationEndDate ? new Date(dto.probationEndDate) : undefined,
      agreementStartDate: dto.agreementStartDate ? new Date(dto.agreementStartDate) : undefined,
      agreementEndDate: dto.agreementEndDate ? new Date(dto.agreementEndDate) : undefined,
      pfEnabled: dto.pfEnabled ?? false,
      esiEnabled: dto.esiEnabled ?? false,
      emergencyContact: dto.emergencyContact?.trim(),
      emergencyMobile: dto.emergencyMobile?.trim(),
      joinedAt: dto.joinedAt ? new Date(dto.joinedAt) : new Date(),
      createdBy,
    };
  }

  // ─── Documents & experience ────────────────────────────────────────────────

  async addDocument(
    tenantId: string,
    employeeId: string,
    dto: { docType: string; title: string; fileUrl: string; fileName?: string; expiresAt?: string },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, employeeId);
    const doc = await this.prisma.manufactureEmployeeDocument.create({
      data: {
        tenantId,
        employeeId,
        docType: dto.docType as ManufactureEmployeeDocType,
        title: dto.title.trim(),
        fileUrl: dto.fileUrl,
        fileName: dto.fileName,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
        createdBy,
      },
    });
    return { document: doc };
  }

  async deleteDocument(tenantId: string, employeeId: string, docId: string) {
    const doc = await this.prisma.manufactureEmployeeDocument.findFirst({
      where: { id: docId, tenantId, employeeId },
    });
    if (!doc) throw new NotFoundException('Document not found');
    await this.prisma.manufactureEmployeeDocument.delete({ where: { id: docId } });
    return { deleted: true };
  }

  async addExperience(
    tenantId: string,
    employeeId: string,
    dto: { companyName: string; roleTitle: string; fromDate?: string; toDate?: string; description?: string },
  ) {
    await this.assertEmployee(tenantId, employeeId);
    const exp = await this.prisma.manufactureEmployeeExperience.create({
      data: {
        tenantId,
        employeeId,
        companyName: dto.companyName.trim(),
        roleTitle: dto.roleTitle.trim(),
        fromDate: dto.fromDate ? new Date(dto.fromDate) : undefined,
        toDate: dto.toDate ? new Date(dto.toDate) : undefined,
        description: dto.description?.trim(),
      },
    });
    return { experience: exp };
  }

  async deleteExperience(tenantId: string, employeeId: string, expId: string) {
    const exp = await this.prisma.manufactureEmployeeExperience.findFirst({
      where: { id: expId, tenantId, employeeId },
    });
    if (!exp) throw new NotFoundException('Experience not found');
    await this.prisma.manufactureEmployeeExperience.delete({ where: { id: expId } });
    return { deleted: true };
  }

  // ─── Attendance ────────────────────────────────────────────────────────────

  async listAttendance(tenantId: string, from: string, to: string, employeeId?: string) {
    const rows = await this.prisma.manufactureEmployeeAttendance.findMany({
      where: {
        tenantId,
        workDate: dbWorkDateRange(from, to),
        ...(employeeId ? { employeeId } : {}),
      },
      orderBy: [{ workDate: 'desc' }, { employee: { fullName: 'asc' } }],
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, isFieldStaff: true } },
        shift: { select: { id: true, name: true } },
      },
    });
    return {
      attendance: rows.map((r) => ({
        ...r,
        hoursWorked: r.hoursWorked != null ? Number(r.hoursWorked) : null,
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
      })),
    };
  }

  async markAttendance(
    tenantId: string,
    dto: {
      employeeId: string;
      workDate: string;
      status?: string;
      shiftId?: string;
      checkIn?: string;
      checkOut?: string;
      latitude?: number;
      longitude?: number;
      locationNote?: string;
      checkInPhotoUrl?: string;
      checkOutPhotoUrl?: string;
      notes?: string;
    },
    createdBy?: string,
  ) {
    await this.assertEmployee(tenantId, dto.employeeId);
    const workDate = dbDateFromIstCalendar(dto.workDate);
    const status = (dto.status as ManufactureAttendanceStatus) ?? ManufactureAttendanceStatus.PRESENT;

    let hoursWorked: number | undefined;
    if (dto.checkIn && dto.checkOut) {
      const ms = new Date(dto.checkOut).getTime() - new Date(dto.checkIn).getTime();
      hoursWorked = round2(ms / 3600000);
    } else if (status === ManufactureAttendanceStatus.HALF_DAY) {
      hoursWorked = 4;
    } else if (status === ManufactureAttendanceStatus.PRESENT || status === ManufactureAttendanceStatus.ON_DUTY) {
      hoursWorked = 8;
    }

    const row = await this.prisma.manufactureEmployeeAttendance.upsert({
      where: { employeeId_workDate: { employeeId: dto.employeeId, workDate } },
      create: {
        tenantId,
        employeeId: dto.employeeId,
        workDate,
        status,
        shiftId: dto.shiftId,
        checkIn: dto.checkIn ? new Date(dto.checkIn) : undefined,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
        hoursWorked,
        latitude: dto.latitude,
        longitude: dto.longitude,
        locationNote: dto.locationNote?.trim(),
        checkInPhotoUrl: dto.checkInPhotoUrl,
        checkOutPhotoUrl: dto.checkOutPhotoUrl,
        notes: dto.notes?.trim(),
        createdBy,
      },
      update: {
        status,
        shiftId: dto.shiftId,
        checkIn: dto.checkIn ? new Date(dto.checkIn) : undefined,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
        hoursWorked,
        latitude: dto.latitude,
        longitude: dto.longitude,
        locationNote: dto.locationNote?.trim(),
        checkInPhotoUrl: dto.checkInPhotoUrl,
        checkOutPhotoUrl: dto.checkOutPhotoUrl,
        notes: dto.notes?.trim(),
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
    });
    return { attendance: row };
  }

  private async assertFactoryGeofence(
    tenantId: string,
    latitude: number,
    longitude: number,
    employeeIsFieldStaff: boolean,
  ) {
    if (employeeIsFieldStaff) return;
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseHrmConfig(settings?.hrmConfig);
    if (!cfg.requireGeofenceForFactoryCheckIn) return;
    if (cfg.factoryLatitude == null || cfg.factoryLongitude == null) {
      throw new BadRequestException('Factory GPS not configured in HRM settings');
    }
    const radius = cfg.geofenceRadiusMeters ?? 200;
    const dist = haversineMeters(latitude, longitude, cfg.factoryLatitude, cfg.factoryLongitude);
    if (dist > radius) {
      throw new BadRequestException(
        `Outside factory geofence (${Math.round(dist)}m away, limit ${radius}m)`,
      );
    }
  }

  async getHrmGeoConfig(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseHrmConfig(settings?.hrmConfig);
    const payrollCycle = parsePayrollCycle(cfg);
    const incentiveCycle = parseIncentiveCycle(cfg);
    const payrollPeriod = resolvePayrollPeriod(payrollCycle);
    const incentivePeriod = resolveIncentiveSalesPeriod(incentiveCycle);
    return {
      hrmConfig: {
        factoryLatitude: cfg.factoryLatitude ?? null,
        factoryLongitude: cfg.factoryLongitude ?? null,
        geofenceRadiusMeters: cfg.geofenceRadiusMeters ?? 200,
        requireGeofenceForFactoryCheckIn: cfg.requireGeofenceForFactoryCheckIn ?? false,
        idCardOrientation: cfg.idCardOrientation ?? 'vertical',
        payrollCycle: { ...DEFAULT_PAYROLL_CYCLE, ...payrollCycle },
        incentiveCycle: { ...DEFAULT_INCENTIVE_CYCLE, ...incentiveCycle },
      },
      payrollPeriod,
      incentivePeriod,
    };
  }

  async listFieldRoutePings(
    tenantId: string,
    from: string,
    to: string,
    employeeId?: string,
  ) {
    const { start, end } = istPeriodRange(from, to);
    const pings = await this.prisma.manufactureFieldLocationLog.findMany({
      where: {
        tenantId,
        recordedAt: { gte: start, lte: end },
        ...(employeeId ? { employeeId } : {}),
      },
      orderBy: [{ recordedAt: 'asc' }],
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, isFieldStaff: true } },
      },
    });
    return {
      pings: pings.map((p) => ({
        ...p,
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        accuracyM: p.accuracyM != null ? Number(p.accuracyM) : null,
      })),
    };
  }

  async recordFieldRoutePing(
    tenantId: string,
    dto: {
      employeeId: string;
      latitude: number;
      longitude: number;
      accuracyM?: number;
      photoUrl?: string;
      visitNote?: string;
      pingType?: 'CHECK_IN' | 'VISIT' | 'CHECK_OUT';
    },
    createdBy?: string,
  ) {
    const employee = await this.assertEmployee(tenantId, dto.employeeId);
    const ping = await this.prisma.manufactureFieldLocationLog.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        latitude: dto.latitude,
        longitude: dto.longitude,
        accuracyM: dto.accuracyM,
        photoUrl: dto.photoUrl,
        visitNote: dto.visitNote?.trim(),
        pingType: dto.pingType ?? 'VISIT',
        createdBy,
      },
    });

    const workDate = istCalendarDate();
    const status =
      dto.pingType === 'CHECK_OUT'
        ? ManufactureAttendanceStatus.PRESENT
        : ManufactureAttendanceStatus.ON_DUTY;
    await this.markAttendance(
      tenantId,
      {
        employeeId: dto.employeeId,
        workDate,
        status,
        checkIn: dto.pingType !== 'CHECK_OUT' ? new Date().toISOString() : undefined,
        checkOut: dto.pingType === 'CHECK_OUT' ? new Date().toISOString() : undefined,
        latitude: dto.latitude,
        longitude: dto.longitude,
        checkInPhotoUrl: dto.photoUrl,
        locationNote: dto.visitNote,
        notes:
          dto.pingType === 'CHECK_OUT'
            ? 'Field route check-out'
            : dto.pingType === 'CHECK_IN'
              ? 'Field route check-in'
              : 'Field visit ping',
      },
      createdBy,
    );

    return {
      ping: {
        ...ping,
        latitude: Number(ping.latitude),
        longitude: Number(ping.longitude),
        accuracyM: ping.accuracyM != null ? Number(ping.accuracyM) : null,
      },
      employee: { fullName: employee.fullName, isFieldStaff: employee.isFieldStaff },
    };
  }

  async faceCheckIn(
    tenantId: string,
    employeeId: string,
    dto: {
      latitude: number;
      longitude: number;
      checkInPhotoUrl: string;
      locationNote?: string;
      notes?: string;
    },
    createdBy?: string,
  ) {
    const employee = await this.assertEmployee(tenantId, employeeId);
    if (dto.latitude == null || dto.longitude == null) {
      throw new BadRequestException('GPS location required for factory check-in');
    }
    await this.assertFactoryGeofence(
      tenantId,
      dto.latitude,
      dto.longitude,
      employee.isFieldStaff,
    );
    const workDate = istCalendarDate();
    return this.markAttendance(
      tenantId,
      {
        employeeId,
        workDate,
        status: 'PRESENT',
        checkIn: new Date().toISOString(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        checkInPhotoUrl: dto.checkInPhotoUrl,
        locationNote: dto.locationNote,
        notes: dto.notes ?? 'Face / selfie check-in',
      },
      createdBy,
    );
  }

  async fieldCheckIn(
    tenantId: string,
    employeeId: string,
    dto: { latitude: number; longitude: number; checkInPhotoUrl?: string; locationNote?: string; notes?: string },
    createdBy?: string,
  ) {
    return this.recordFieldRoutePing(
      tenantId,
      {
        employeeId,
        latitude: dto.latitude,
        longitude: dto.longitude,
        photoUrl: dto.checkInPhotoUrl,
        visitNote: dto.locationNote,
        pingType: 'CHECK_IN',
      },
      createdBy,
    );
  }

  // ─── Payroll ───────────────────────────────────────────────────────────────

  private async aggregatePayroll(
    tenantId: string,
    fromCal: string,
    toCal: string,
    _periodDays: number,
    filters?: {
      legalEntityId?: string;
      retailBranchId?: string;
      employeeId?: string;
      workPlacement?: string;
      workforceScope?: 'branch' | 'company';
    },
  ) {
    let warehouseIdsForEntity: string[] = [];
    if (filters?.legalEntityId) {
      const rows = await this.prisma.warehouse.findMany({
        where: { tenantId, legalEntityId: filters.legalEntityId, deletedAt: null },
        select: { id: true },
      });
      warehouseIdsForEntity = rows.map((r) => r.id);
    }

    const employees = await this.prisma.manufactureEmployee.findMany({
      where: {
        tenantId,
        isActive: true,
        ...(filters?.employeeId ? { id: filters.employeeId } : {}),
        ...(filters?.workPlacement ? { workPlacement: filters.workPlacement as never } : {}),
        ...(filters?.retailBranchId
          ? {
              retailBranchStaff: {
                some: {
                  retailBranchId: filters.retailBranchId,
                  approvalStatus: 'ACTIVE',
                },
              },
            }
          : {}),
        ...(filters?.workforceScope === 'branch'
          ? {
              retailBranchStaff: {
                some: {
                  approvalStatus: 'ACTIVE',
                  ...(filters.retailBranchId ? { retailBranchId: filters.retailBranchId } : {}),
                },
              },
            }
          : {}),
        ...(filters?.workforceScope === 'company'
          ? {
              NOT: {
                retailBranchStaff: {
                  some: { approvalStatus: 'ACTIVE' },
                },
              },
            }
          : {}),
        ...(filters?.legalEntityId
          ? {
              OR: [
                { legalEntityId: filters.legalEntityId },
                ...(warehouseIdsForEntity.length
                  ? [{ warehouseAssignments: { some: { warehouseId: { in: warehouseIdsForEntity } } } }]
                  : []),
              ],
            }
          : {}),
      },
      orderBy: { fullName: 'asc' },
    });

    const attendance = await this.prisma.manufactureEmployeeAttendance.findMany({
      where: {
        tenantId,
        workDate: dbWorkDateRange(fromCal, toCal),
        status: {
          in: [
            ManufactureAttendanceStatus.PRESENT,
            ManufactureAttendanceStatus.HALF_DAY,
            ManufactureAttendanceStatus.ON_DUTY,
          ],
        },
      },
    });

    const daysByEmp = new Map<string, number>();
    for (const a of attendance) {
      const add = a.status === ManufactureAttendanceStatus.HALF_DAY ? 0.5 : 1;
      daysByEmp.set(a.employeeId, (daysByEmp.get(a.employeeId) ?? 0) + add);
    }

    const linePromises = employees.map(async (e) => {
      const daysPresent = daysByEmp.get(e.id) ?? 0;
      const wageType = e.wageType ?? ManufactureWageType.MONTHLY;
      let salaryBasic = 0;
      let salaryHra = 0;
      let salaryTa = 0;
      let salaryDa = 0;

      if (wageType === ManufactureWageType.DAILY) {
        const rate = e.dailyWage != null ? Number(e.dailyWage) : 0;
        salaryBasic = round2(rate * daysPresent);
      } else if (wageType === ManufactureWageType.HOURLY) {
        const rate = e.dailyWage != null ? Number(e.dailyWage) : 0;
        const hours = attendance
          .filter((a) => a.employeeId === e.id)
          .reduce((s, a) => s + (a.hoursWorked != null ? Number(a.hoursWorked) : 8), 0);
        salaryBasic = round2(rate * hours);
      } else {
        const prorated = prorateMonthly(monthlySalaryParts(e), daysPresent);
        salaryBasic = prorated.salaryBasic;
        salaryHra = prorated.salaryHra;
        salaryTa = prorated.salaryTa;
        salaryDa = prorated.salaryDa;
      }

      const incentives = 0;
      const branchIncentive = 0;
      const pfDeduction = e.pfEnabled
        ? round2((salaryBasic + salaryHra + salaryTa + salaryDa) * 0.12)
        : 0;
      const esiDeduction = e.esiEnabled
        ? round2((salaryBasic + salaryHra + salaryTa + salaryDa) * 0.0075)
        : 0;
      const finePending = await this.advanced.getPendingFines(tenantId, e.id);
      const baseForAdvanceCap = salaryBasic + salaryHra + salaryTa + salaryDa;
      const advancePlan = await this.advanced.planAdvanceForPayroll(
        tenantId,
        e.id,
        wageType,
        baseForAdvanceCap,
      );
      const advanceRecovery = advancePlan.principalRecovery;
      const advanceInterest = advancePlan.interest;
      const fineDeduction = round2(finePending);
      const otherDeduction = await this.advanced.getOtherDeductionSlice(tenantId, e.id);
      const tdsDeduction = computeTds(
        salaryBasic + salaryHra + salaryTa + salaryDa,
        Number(e.tdsRatePct ?? 0),
      );
      const { baseAmount, deductions, netPay } = computePayrollNet({
        salaryBasic,
        salaryHra,
        salaryTa,
        salaryDa,
        incentives,
        branchIncentive,
        incentivePaySeparately: e.incentivePaySeparately,
        pfDeduction,
        esiDeduction,
        fineDeduction,
        advanceRecovery,
        advanceInterest,
        otherDeduction,
        tdsDeduction,
        manualAdjustment: 0,
      });

      return {
        employeeId: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        legalEntityId: e.legalEntityId,
        wageType,
        daysPresent,
        baseAmount,
        salaryBasic,
        salaryHra,
        salaryTa,
        salaryDa,
        branchIncentive,
        tdsDeduction,
        incentives,
        deductions,
        pfDeduction,
        esiDeduction,
        fineDeduction,
        advanceRecovery,
        advanceInterest,
        advanceOutstanding: advancePlan.outstanding,
        otherDeduction,
        netPay,
        incentivePaySeparately: e.incentivePaySeparately,
      };
    });
    return Promise.all(linePromises);
  }

  async payrollPreview(
    tenantId: string,
    from: string,
    to: string,
    filters?: {
      legalEntityId?: string;
      retailBranchId?: string;
      employeeId?: string;
      workPlacement?: string;
      workforceScope?: 'branch' | 'company';
    },
  ) {
    const { days } = istPeriodRange(from, to);
    const lines = await this.aggregatePayroll(tenantId, from, to, days, filters);
    const totalGross = round2(
      lines.reduce((s, l) => s + l.baseAmount + l.incentives + (l.branchIncentive ?? 0), 0),
    );
    const totalDeductions = round2(lines.reduce((s, l) => s + l.deductions, 0));
    const totalNet = round2(lines.reduce((s, l) => s + l.netPay, 0));
    return { from, to, periodDays: days, totalGross, totalDeductions, totalNet, lines, filters };
  }

  async createPayrollRun(
    tenantId: string,
    dto: {
      from: string;
      to: string;
      notes?: string;
      legalEntityId?: string;
      retailBranchId?: string;
      employeeId?: string;
      workPlacement?: string;
      workforceScope?: 'branch' | 'company';
    },
    createdBy?: string,
  ) {
    const filters = {
      legalEntityId: dto.legalEntityId,
      retailBranchId: dto.retailBranchId,
      employeeId: dto.employeeId,
      workPlacement: dto.workPlacement,
      workforceScope: dto.workforceScope,
    };
    const preview = await this.payrollPreview(tenantId, dto.from, dto.to, filters);
    const run = await this.prisma.manufacturePayrollRun.create({
      data: {
        tenantId,
        periodFrom: new Date(dto.from),
        periodTo: new Date(dto.to),
        status: ManufacturePayrollStatus.DRAFT,
        totalGross: preview.totalGross,
        totalDeductions: preview.totalDeductions,
        totalNet: preview.totalNet,
        notes: dto.notes,
        createdBy,
        lines: {
          create: preview.lines.map((l) => ({
            employeeId: l.employeeId,
            wageType: l.wageType,
            daysPresent: l.daysPresent,
            baseAmount: l.baseAmount,
            salaryBasic: l.salaryBasic ?? l.baseAmount,
            salaryHra: l.salaryHra ?? 0,
            salaryTa: l.salaryTa ?? 0,
            salaryDa: l.salaryDa ?? 0,
            branchIncentive: l.branchIncentive ?? 0,
            tdsDeduction: l.tdsDeduction ?? 0,
            incentives: l.incentives,
            deductions: l.deductions,
            pfDeduction: l.pfDeduction,
            esiDeduction: l.esiDeduction,
            fineDeduction: l.fineDeduction,
            advanceRecovery: l.advanceRecovery,
            advanceInterest: l.advanceInterest ?? 0,
            otherDeduction: l.otherDeduction,
            manualAdjustment: 0,
            netPay: l.netPay,
          })),
        },
      },
      include: {
        lines: {
          include: { employee: { select: ManufacturingHrmService.payrollEmployeeSelect } },
        },
      },
    });
    return { run: this.mapPayrollRun(run) };
  }

  async listPayrollRuns(tenantId: string) {
    const runs = await this.prisma.manufacturePayrollRun.findMany({
      where: { tenantId },
      orderBy: { periodFrom: 'desc' },
      take: 24,
      include: { _count: { select: { lines: true } } },
    });
    return {
      runs: runs.map((r) => ({
        ...r,
        totalGross: Number(r.totalGross),
        totalDeductions: Number(r.totalDeductions),
        totalNet: Number(r.totalNet),
        employeeCount: r._count.lines,
      })),
    };
  }

  private static readonly payrollEmployeeSelect = {
    id: true,
    fullName: true,
    employeeCode: true,
    wageType: true,
    department: true,
    designation: true,
    bankName: true,
    bankAccountNo: true,
    bankIfsc: true,
    pfEnabled: true,
    esiEnabled: true,
    incentivePaySeparately: true,
    departmentRel: { select: { name: true } },
    designationRel: { select: { name: true } },
  } as const;

  async getPayrollRun(tenantId: string, id: string) {
    const run = await this.prisma.manufacturePayrollRun.findFirst({
      where: { id, tenantId },
      include: {
        lines: {
          include: { employee: { select: ManufacturingHrmService.payrollEmployeeSelect } },
        },
      },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    return { run: this.mapPayrollRun(run) };
  }

  async updatePayrollLine(
    tenantId: string,
    runId: string,
    lineId: string,
    dto: {
      incentives?: number;
      branchIncentive?: number;
      fineDeduction?: number;
      advanceRecovery?: number;
      advanceInterest?: number;
      otherDeduction?: number;
      tdsDeduction?: number;
      manualAdjustment?: number;
      incentiveNotes?: string;
      lineNotes?: string;
    },
  ) {
    const run = await this.prisma.manufacturePayrollRun.findFirst({
      where: { id: runId, tenantId },
      include: { lines: true },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (run.status !== ManufacturePayrollStatus.DRAFT) {
      throw new BadRequestException('Only draft payroll can be edited');
    }
    const line = run.lines.find((l) => l.id === lineId);
    if (!line) throw new NotFoundException('Payroll line not found');

    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: line.employeeId, tenantId },
    });
    const incentives = dto.incentives ?? Number(line.incentives);
    const branchIncentive = dto.branchIncentive ?? Number(line.branchIncentive);
    const pfDeduction = Number(line.pfDeduction);
    const esiDeduction = Number(line.esiDeduction);
    const fineDeduction = dto.fineDeduction ?? Number(line.fineDeduction);
    const advanceRecovery = dto.advanceRecovery ?? Number(line.advanceRecovery);
    const advanceInterest = dto.advanceInterest ?? Number(line.advanceInterest ?? 0);
    const otherDeduction = dto.otherDeduction ?? Number(line.otherDeduction);
    const tdsDeduction = dto.tdsDeduction ?? Number(line.tdsDeduction);
    const manualAdjustment = dto.manualAdjustment ?? Number(line.manualAdjustment ?? 0);
    const salaryBasic = Number(line.salaryBasic);
    const salaryHra = Number(line.salaryHra);
    const salaryTa = Number(line.salaryTa);
    const salaryDa = Number(line.salaryDa);
    const { baseAmount, deductions, netPay } = computePayrollNet({
      salaryBasic,
      salaryHra,
      salaryTa,
      salaryDa,
      incentives,
      branchIncentive,
      incentivePaySeparately: employee?.incentivePaySeparately ?? false,
      pfDeduction,
      esiDeduction,
      fineDeduction,
      advanceRecovery,
      advanceInterest,
      otherDeduction,
      tdsDeduction,
      manualAdjustment,
    });

    await this.prisma.manufacturePayrollLine.update({
      where: { id: lineId },
      data: {
        incentives,
        branchIncentive,
        baseAmount,
        fineDeduction,
        advanceRecovery,
        advanceInterest,
        otherDeduction,
        tdsDeduction,
        manualAdjustment,
        deductions,
        netPay,
        incentiveNotes: dto.incentiveNotes,
        lineNotes: dto.lineNotes,
      },
    });

    const lines = await this.prisma.manufacturePayrollLine.findMany({ where: { payrollRunId: runId } });
    const totalGross = round2(
      lines.reduce(
        (s, l) => s + Number(l.baseAmount) + Number(l.incentives) + Number(l.branchIncentive),
        0,
      ),
    );
    const totalDeductions = round2(lines.reduce((s, l) => s + Number(l.deductions), 0));
    const totalNet = round2(lines.reduce((s, l) => s + Number(l.netPay), 0));
    await this.prisma.manufacturePayrollRun.update({
      where: { id: runId },
      data: { totalGross, totalDeductions, totalNet },
    });

    return this.getPayrollRun(tenantId, runId);
  }

  async updatePayrollStatus(tenantId: string, id: string, status: 'APPROVED' | 'PAID') {
    const run = await this.prisma.manufacturePayrollRun.findFirst({
      where: { id, tenantId },
      include: { lines: true },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (run.status === ManufacturePayrollStatus.PAID) {
      throw new BadRequestException('Payroll already paid');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.manufacturePayrollRun.update({
        where: { id },
        data: {
          status: status as ManufacturePayrollStatus,
          approvedAt: status === 'APPROVED' ? new Date() : run.approvedAt,
          paidAt: status === 'PAID' ? new Date() : run.paidAt,
        },
      });
      if (status === 'PAID') {
        for (const line of run.lines) {
          const advRec = Number(line.advanceRecovery);
          const fine = Number(line.fineDeduction);
          if (advRec > 0) {
            await this.advanced.recoverAdvance(tx, tenantId, line.employeeId, advRec);
          }
          if (fine > 0) {
            await this.advanced.recoverFines(tx, tenantId, line.employeeId, fine);
          }
          const other = Number(line.otherDeduction);
          if (other > 0) {
            await this.advanced.recoverOtherDeductions(tx, tenantId, line.employeeId, other);
          }
        }
      }
      return row;
    });
    return { run: { ...updated, totalNet: Number(updated.totalNet) } };
  }

  async listHrmRoles(tenantId: string) {
    await this.hrmTeam.ensureHrmLoginRoles(tenantId);
    const rows = await this.prisma.role.findMany({
      where: { tenantId, code: { startsWith: 'MFG_' }, deletedAt: null },
      select: { code: true, name: true, description: true },
    });
    const byCode = new Map(rows.map((r) => [r.code, r]));
    const catalogCodes = new Set(MFG_ROLE_CATALOG.map((c) => c.code));
    const merged = MFG_ROLE_CATALOG.map((c) => {
      const db = byCode.get(c.code);
      return enrichMfgRole(c.code, db?.name ?? c.name, db?.description ?? c.description);
    });
    for (const r of rows) {
      if (!catalogCodes.has(r.code)) {
        merged.push(enrichMfgRole(r.code, r.name, r.description));
      }
    }
    const roles = sortEnrichedRoles(merged);
    return { roles };
  }

  private mapPayrollRun(
    run: Prisma.ManufacturePayrollRunGetPayload<{
      include: { lines: { include: { employee: { select: typeof ManufacturingHrmService.payrollEmployeeSelect } } } };
    }>,
  ) {
    return {
      ...run,
      totalGross: Number(run.totalGross),
      totalDeductions: Number(run.totalDeductions),
      totalNet: Number(run.totalNet),
      lines: run.lines.map((l) => ({
        ...l,
        incentivePaySeparately: l.employee?.incentivePaySeparately ?? false,
        daysPresent: Number(l.daysPresent),
        baseAmount: Number(l.baseAmount),
        salaryBasic: Number(l.salaryBasic),
        salaryHra: Number(l.salaryHra),
        salaryTa: Number(l.salaryTa),
        salaryDa: Number(l.salaryDa),
        branchIncentive: Number(l.branchIncentive),
        tdsDeduction: Number(l.tdsDeduction),
        incentives: Number(l.incentives),
        deductions: Number(l.deductions),
        pfDeduction: Number(l.pfDeduction),
        esiDeduction: Number(l.esiDeduction),
        fineDeduction: Number(l.fineDeduction),
        advanceRecovery: Number(l.advanceRecovery),
        advanceInterest: Number(l.advanceInterest ?? 0),
        otherDeduction: Number(l.otherDeduction),
        manualAdjustment: Number(l.manualAdjustment ?? 0),
        netPay: Number(l.netPay),
      })),
    };
  }

  /** Current signing key. Keeps JWT_SECRET / APP_SECRET if production already uses them (printed QR codes stay valid). */
  private idCardVerifySecret() {
    return derivedSecret('employee-id-card', ['ID_CARD_SIGNING_SECRET', 'JWT_SECRET', 'APP_SECRET']);
  }

  /** Keys accepted when verifying a QR: current key, plus the old hardcoded key only during ACCEPT_LEGACY_SIGNATURES. */
  private idCardVerifySecrets(): string[] {
    const keys = [this.idCardVerifySecret()];
    if (legacySignaturesAccepted()) keys.push(LEGACY_SIGNING_SECRETS.idCard);
    return keys;
  }

  private resolveMfgWebOrigin(slug: string, webOrigin?: string) {
    const fromReq = webOrigin?.trim().replace(/\/$/, '');
    if (fromReq && fromReq.startsWith('http')) return fromReq;
    const env = process.env.MANUFACTURING_WEB_ORIGIN?.trim().replace(/\/$/, '');
    if (env) return env;
    return `https://${slug}.amoghnya.in`;
  }

  async buildEmployeeIdCard(
    tenantId: string,
    employeeId: string,
    retailBranchId?: string,
    webOrigin?: string,
  ) {
    const { input, employeeCode, employeeName } = await this.composeEmployeeIdCardInput(
      tenantId,
      employeeId,
      retailBranchId,
      webOrigin,
    );
    const html = await renderEmployeeIdCardHtml(input);
    const orientation = input.orientation ?? 'vertical';
    return {
      html,
      layout: orientation === 'vertical' ? 'ID_CR80_VERTICAL' : 'ID_CR80',
      orientation,
      qrVerifyUrl: input.qrVerifyUrl,
      qrPngDataUrl: input.qrFrontDataUrl,
      fileName: `id-${employeeCode}.pdf`,
      idCardDisplayNumber: input.idCardDisplayNumber ?? input.employeeCode,
      employee: {
        id: input.employeeId ?? employeeId,
        fullName: employeeName,
        employeeCode,
      },
    };
  }

  async exportEmployeeIdCardPdf(
    tenantId: string,
    employeeId: string,
    retailBranchId?: string,
    webOrigin?: string,
  ) {
    const { input, employeeCode } = await this.composeEmployeeIdCardInput(
      tenantId,
      employeeId,
      retailBranchId,
      webOrigin,
    );
    const buffer = await generateEmployeeIdCardPdfBuffer(input);
    return { buffer, fileName: `id-${employeeCode}.pdf` };
  }

  async exportEmployeeIdCardJpg(
    tenantId: string,
    employeeId: string,
    side: 'front' | 'back',
    dpi: number,
    retailBranchId?: string,
    webOrigin?: string,
  ) {
    const { input, employeeCode } = await this.composeEmployeeIdCardInput(
      tenantId,
      employeeId,
      retailBranchId,
      webOrigin,
    );
    const jpgs = await generateEmployeeIdCardJpgs(input, { dpi });
    const match = jpgs.find((j) => j.card === 0 && j.side === side);
    if (!match) throw new NotFoundException('ID card side not found');
    return { buffer: match.buffer, fileName: `id-${employeeCode}-${side}.jpg` };
  }

  async exportBatchEmployeeIdCardPdf(
    tenantId: string,
    employeeIds: string[],
    retailBranchId?: string,
    webOrigin?: string,
  ) {
    const unique = [...new Set(employeeIds.map((id) => id.trim()).filter(Boolean))];
    if (!unique.length) throw new BadRequestException('employeeIds required');

    const inputs: EmployeeIdCardInput[] = [];
    for (const id of unique) {
      const { input } = await this.composeEmployeeIdCardInput(tenantId, id, retailBranchId, webOrigin);
      inputs.push(input);
    }
    const buffer = await generateEmployeeIdCardPdfBuffer(inputs);
    return { buffer, fileName: `id-cards-${unique.length}.pdf` };
  }

  async buildIdCardSettingsPreview(
    tenantId: string,
    webOrigin?: string,
    overrides?: {
      primaryColor?: string;
      accentColor?: string;
      orientation?: 'vertical' | 'horizontal';
    },
  ) {
    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
      select: {
        businessName: true,
        tagline: true,
        logoUrl: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
        authorizedSignatoryName: true,
        slug: true,
        primaryColor: true,
        hrmConfig: true,
      },
    });
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessName: true },
    });
    const primaryEntity = await this.prisma.legalEntity.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      select: { legalName: true },
    });
    const sampleBranch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { code: 'asc' },
      select: { name: true, code: true },
    });

    const hrmCfg = parseHrmConfig(settings?.hrmConfig);
    const orientation =
      overrides?.orientation === 'horizontal' || overrides?.orientation === 'vertical'
        ? overrides.orientation
        : hrmCfg.idCardOrientation ?? 'vertical';
    const legalName = primaryEntity?.legalName;
    const companyDisplayName =
      legalName?.trim() ||
      settings?.businessName?.trim() ||
      tenant?.businessName?.trim() ||
      'Your company';
    const branchName = sampleBranch?.name ?? 'Sample outlet';
    const branchCode = sampleBranch?.code ?? 'OUT-01';
    const sampleEmpCode = 'EMP-PREVIEW-0042';
    const idCardDisplayNumber = formatIdCardDisplayNumber({
      employeeCode: sampleEmpCode,
      legalEntityName: legalName,
      companyName: companyDisplayName,
      branchCode,
      workPlacement: 'TRADE_BRANCH',
    });

    const issuedAt = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    const validUntil = new Date();
    validUntil.setFullYear(validUntil.getFullYear() + 2);
    const validUntilStr = validUntil.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    const companyAddress = [
      settings?.address?.trim(),
      [settings?.city, settings?.state].filter(Boolean).join(', '),
      settings?.pincode,
    ]
      .filter(Boolean)
      .join(' · ');

    const origin = this.resolveMfgWebOrigin(settings?.slug ?? 'gumasta', webOrigin);
    const verifyToken = signEmployeeIdCardVerify(
      tenantId,
      '00000000-0000-4000-8000-000000000099',
      this.idCardVerifySecret(),
    );
    const qrVerifyUrl = buildEmployeeIdCardVerifyUrl(origin, '00000000-0000-4000-8000-000000000099', verifyToken);

    const input: EmployeeIdCardInput = {
      orientation,
      qrVerifyUrl,
      companyName: companyDisplayName,
      companyTagline: settings?.tagline?.trim() || undefined,
      branchName,
      branchCode,
      fullName: 'Sample Employee',
      employeeCode: sampleEmpCode,
      idCardDisplayNumber,
      designation: 'Branch Manager',
      department: 'Operations',
      mobile: '9876543210',
      issuedAt,
      validUntil: validUntilStr,
      placementLabel: 'Retail outlet',
      logoUrl: settings?.logoUrl ?? undefined,
      companyPhone: settings?.phone ?? undefined,
      companyEmail: settings?.email ?? undefined,
      companyAddress: companyAddress || undefined,
      signatoryName: settings?.authorizedSignatoryName ?? undefined,
      primaryColor:
        overrides?.primaryColor?.trim() ||
        hrmCfg.idCardPrimaryColor?.trim() ||
        settings?.primaryColor?.trim() ||
        '#0b3d28',
      accentColor:
        overrides?.accentColor?.trim() || hrmCfg.idCardAccentColor?.trim() || '#f59e0b',
    };

    const html = await renderEmployeeIdCardHtml(input);
    return {
      html,
      layout: orientation === 'vertical' ? 'ID_CR80_VERTICAL' : 'ID_CR80',
      orientation,
      idCardDisplayNumber,
      sampleBranchCode: branchCode,
    };
  }

  private formatPostalAddress(opts: {
    address?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
  }): string {
    return [
      opts.address?.trim(),
      [opts.city, opts.state].filter(Boolean).join(', '),
      opts.pincode?.trim(),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  private async composeEmployeeIdCardInput(
    tenantId: string,
    employeeId: string,
    retailBranchId?: string,
    webOrigin?: string,
  ): Promise<{ input: EmployeeIdCardInput; employeeCode: string; employeeName: string }> {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId },
      include: {
        designationRel: { select: { name: true } },
        departmentRel: { select: { name: true } },
        retailBranchStaff: {
          where: { approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
          orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
          take: 1,
          include: { retailBranch: { select: { id: true, name: true, code: true } } },
        },
      },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const primaryOutlet = employee.retailBranchStaff[0]?.retailBranch;
    const outletId = retailBranchId ?? primaryOutlet?.id;

    let branchName = primaryOutlet?.name ?? 'Head office';
    let branchCode: string | undefined = primaryOutlet?.code;
    if (outletId && outletId !== primaryOutlet?.id) {
      const rb = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: outletId, tenantId },
        select: { name: true, code: true },
      });
      if (rb) {
        branchName = rb.name;
        branchCode = rb.code;
      }
    } else if (!primaryOutlet) {
      branchName =
        employee.workPlacement === 'PLANT'
          ? 'Plant / factory'
          : employee.workPlacement === 'FIELD'
            ? 'Field operations'
            : 'Corporate / HQ';
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessName: true },
    });
    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
      select: {
        businessName: true,
        tagline: true,
        logoUrl: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
        authorizedSignatoryName: true,
        slug: true,
        primaryColor: true,
        hrmConfig: true,
      },
    });
    const hrmCfg = parseHrmConfig(settings?.hrmConfig);
    const orientation = hrmCfg.idCardOrientation ?? 'vertical';
    let legalName: string | undefined;
    let companyAddress: string | undefined;
    if (employee.legalEntityId) {
      const ent = await this.prisma.legalEntity.findFirst({
        where: { id: employee.legalEntityId, tenantId },
        select: {
          legalName: true,
          address: true,
          city: true,
          state: true,
          pincode: true,
        },
      });
      legalName = ent?.legalName;
      const fromEntity = ent ? this.formatPostalAddress(ent) : '';
      if (fromEntity) companyAddress = fromEntity;
    }

    const companyDisplayName =
      legalName?.trim() ||
      settings?.businessName?.trim() ||
      tenant?.businessName?.trim() ||
      'Gumasta';

    const idCardDisplayNumber = formatIdCardDisplayNumber({
      employeeCode: employee.employeeCode,
      legalEntityName: legalName,
      companyName: companyDisplayName,
      branchCode,
      workPlacement: employee.workPlacement ?? undefined,
    });

    const cardPrimary =
      hrmCfg.idCardPrimaryColor?.trim() ||
      settings?.primaryColor?.trim() ||
      '#0b3d28';
    const cardAccent = hrmCfg.idCardAccentColor?.trim() || '#f59e0b';

    const profilePhotoDoc = await this.prisma.manufactureEmployeeDocument.findFirst({
      where: { tenantId, employeeId, docType: 'PHOTO' },
      orderBy: { createdAt: 'desc' },
      select: { fileUrl: true },
    });

    const placementLabel =
      employee.workPlacement === 'TRADE_BRANCH'
        ? 'Retail outlet'
        : employee.workPlacement === 'PLANT'
          ? 'Plant staff'
          : employee.workPlacement === 'FIELD'
            ? 'Field team'
            : 'Company staff';

    const issuedAt = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    const validUntil = new Date();
    validUntil.setFullYear(validUntil.getFullYear() + 2);
    const validUntilStr = validUntil.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    if (!companyAddress) {
      companyAddress =
        this.formatPostalAddress({
          address: settings?.address,
          city: settings?.city,
          state: settings?.state,
          pincode: settings?.pincode,
        }) || undefined;
    }
    const verifyToken = signEmployeeIdCardVerify(tenantId, employee.id, this.idCardVerifySecret());
    const origin = this.resolveMfgWebOrigin(settings?.slug ?? 'gumasta', webOrigin);
    const qrVerifyUrl = buildEmployeeIdCardVerifyUrl(origin, employee.id, verifyToken);
    const qrFrontDataUrl = await qrPngDataUrl(qrVerifyUrl, 180);
    const qrBackDataUrl = await qrPngDataUrl(qrVerifyUrl, 420);

    const dobStr = employee.dateOfBirth
      ? employee.dateOfBirth.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : undefined;

    const input: EmployeeIdCardInput = {
      orientation,
      qrVerifyUrl,
      qrFrontDataUrl,
      qrBackDataUrl,
      companyName: companyDisplayName,
      companyTagline: settings?.tagline?.trim() || undefined,
      branchName,
      branchCode,
      fullName: employee.fullName,
      employeeCode: employee.employeeCode,
      idCardDisplayNumber,
      employeeId: employee.id,
      designation: employee.designationRel?.name ?? employee.designation ?? undefined,
      department: employee.departmentRel?.name ?? employee.department ?? undefined,
      mobile: employee.mobile ?? undefined,
      email: employee.email ?? undefined,
      dateOfBirth: dobStr,
      photoUrl: profilePhotoDoc?.fileUrl ?? undefined,
      logoUrl: settings?.logoUrl ?? undefined,
      companyPhone: settings?.phone ?? undefined,
      companyEmail: settings?.email ?? undefined,
      companyAddress: companyAddress || undefined,
      employeeAddress: employee.address?.trim() || undefined,
      emergencyContact: employee.emergencyContact ?? undefined,
      emergencyMobile: employee.emergencyMobile ?? undefined,
      issuedAt,
      validUntil: validUntilStr,
      placementLabel,
      signatoryName: settings?.authorizedSignatoryName ?? undefined,
      primaryColor: cardPrimary,
      accentColor: cardAccent,
    };

    return {
      input,
      employeeCode: employee.employeeCode,
      employeeName: employee.fullName,
    };
  }

  async getPublicEmployeeIdCardVerify(
    tenantId: string,
    employeeId: string,
    verifyToken: string,
  ) {
    if (!this.idCardVerifySecrets().some((secret) => verifyEmployeeIdCardToken(tenantId, employeeId, verifyToken, secret))) {
      throw new NotFoundException('Invalid or expired verification link');
    }
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId },
      include: {
        designationRel: { select: { name: true } },
        departmentRel: { select: { name: true } },
        retailBranchStaff: {
          where: { approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
          orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
          take: 1,
          include: { retailBranch: { select: { name: true, code: true } } },
        },
      },
    });
    if (!employee || !employee.isActive) {
      throw new NotFoundException('Employee not found');
    }
    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
      select: { businessName: true, logoUrl: true, tagline: true },
    });
    const profilePhotoDoc = await this.prisma.manufactureEmployeeDocument.findFirst({
      where: { tenantId, employeeId, docType: 'PHOTO' },
      orderBy: { createdAt: 'desc' },
      select: { fileUrl: true },
    });
    const outlet = employee.retailBranchStaff[0]?.retailBranch;
    return {
      verified: true,
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        employeeCode: employee.employeeCode,
        designation: employee.designationRel?.name ?? employee.designation,
        department: employee.departmentRel?.name ?? employee.department,
        mobile: employee.mobile,
        branchName: outlet?.name,
        branchCode: outlet?.code,
        photoUrl: embedPrintAssetUrl(profilePhotoDoc?.fileUrl ?? undefined),
      },
      company: {
        name: settings?.businessName ?? 'Company',
        logoUrl: embedPrintAssetUrl(settings?.logoUrl ?? undefined),
        tagline: settings?.tagline,
      },
    };
  }

  async listMyPayslips(tenantId: string, userId: string) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const lines = await this.prisma.manufacturePayrollLine.findMany({
      where: {
        employeeId: employee.id,
        payrollRun: {
          tenantId,
          status: { in: [ManufacturePayrollStatus.APPROVED, ManufacturePayrollStatus.PAID] },
        },
      },
      include: {
        payrollRun: { select: { id: true, periodFrom: true, periodTo: true, status: true, paidAt: true } },
      },
      orderBy: { payrollRun: { periodTo: 'desc' } },
      take: 36,
    });
    return {
      payslips: lines.map((l) => ({
        lineId: l.id,
        runId: l.payrollRunId,
        periodFrom: l.payrollRun.periodFrom,
        periodTo: l.payrollRun.periodTo,
        status: l.payrollRun.status,
        paidAt: l.payrollRun.paidAt,
        netPay: Number(l.netPay),
        baseAmount: Number(l.baseAmount),
        branchIncentive: Number(l.branchIncentive),
        incentives: Number(l.incentives),
      })),
    };
  }

  async getMyPayslipLine(tenantId: string, userId: string, lineId: string) {
    const { employee } = await this.getMyEmployee(tenantId, userId);
    const line = await this.prisma.manufacturePayrollLine.findFirst({
      where: {
        id: lineId,
        employeeId: employee.id,
        payrollRun: {
          tenantId,
          status: { in: [ManufacturePayrollStatus.APPROVED, ManufacturePayrollStatus.PAID] },
        },
      },
      include: {
        payrollRun: true,
        employee: { select: ManufacturingHrmService.payrollEmployeeSelect },
      },
    });
    if (!line) throw new NotFoundException('Payslip not found');
    return {
      run: {
        id: line.payrollRun.id,
        periodFrom: line.payrollRun.periodFrom,
        periodTo: line.payrollRun.periodTo,
        status: line.payrollRun.status,
        paidAt: line.payrollRun.paidAt,
      },
      line: {
        ...line,
        daysPresent: Number(line.daysPresent),
        baseAmount: Number(line.baseAmount),
        salaryBasic: Number(line.salaryBasic),
        salaryHra: Number(line.salaryHra),
        salaryTa: Number(line.salaryTa),
        salaryDa: Number(line.salaryDa),
        branchIncentive: Number(line.branchIncentive),
        tdsDeduction: Number(line.tdsDeduction),
        incentives: Number(line.incentives),
        deductions: Number(line.deductions),
        netPay: Number(line.netPay),
        pfDeduction: Number(line.pfDeduction),
        esiDeduction: Number(line.esiDeduction),
        fineDeduction: Number(line.fineDeduction),
        advanceRecovery: Number(line.advanceRecovery),
        otherDeduction: Number(line.otherDeduction),
      },
    };
  }

  private annualCtcFromEmployee(employee: {
    monthlySalary: Prisma.Decimal | null;
    salaryBasic: Prisma.Decimal | null;
    salaryHra: Prisma.Decimal | null;
    salaryTa: Prisma.Decimal | null;
    salaryDa: Prisma.Decimal | null;
  }): number {
    const monthly = Number(employee.monthlySalary ?? 0);
    if (monthly > 0) return Math.round(monthly * 12);
    const parts = [
      Number(employee.salaryBasic ?? 0),
      Number(employee.salaryHra ?? 0),
      Number(employee.salaryTa ?? 0),
      Number(employee.salaryDa ?? 0),
    ];
    const sumMonthly = parts.reduce((a, b) => a + b, 0);
    if (sumMonthly > 0) return Math.round(sumMonthly * 12);
    return 0;
  }

  async buildEmployeeLetter(
    tenantId: string,
    employeeId: string,
    letterType: HrmLetterType,
    retailBranchId?: string,
    webOrigin?: string,
  ) {
    const employee = await this.assertEmployee(tenantId, employeeId);
    const { input, employeeCode, employeeName } = await this.composeEmployeeIdCardInput(
      tenantId,
      employeeId,
      retailBranchId,
      webOrigin,
    );

    const prismaType = letterType === 'offer' ? 'OFFER' : 'APPOINTMENT';
    let saved: Awaited<
      ReturnType<typeof this.prisma.manufactureEmployeeLetter.findUnique>
    > = null;
    try {
      saved = await this.prisma.manufactureEmployeeLetter.findUnique({
        where: {
          tenantId_employeeId_letterType: {
            tenantId,
            employeeId,
            letterType: prismaType,
          },
        },
      });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'P2021' && code !== '42P01') throw err;
    }

    const overrides =
      saved?.overrides && typeof saved.overrides === 'object' && !Array.isArray(saved.overrides)
        ? (saved.overrides as Record<string, unknown>)
        : {};

    const refNo = saved?.refNo?.trim() || 'DRAFT';
    const status = saved?.status ?? 'DRAFT';
    const payrollCtc = this.annualCtcFromEmployee(employee);
    let ctc = payrollCtc;
    if (typeof overrides.ctc === 'number' && overrides.ctc > 0) ctc = overrides.ctc;

    const missingFields = this.computeLetterMissingFields(
      letterType,
      employee,
      payrollCtc,
      overrides,
    );
    if (!ctc) ctc = 360_000;

    const joinedStr = employee.joinedAt
      ? employee.joinedAt.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : undefined;

    const data = mapEmployeeToLetterStudioData(input, {
      letterType,
      refNo,
      ctcAnnual: ctc,
      pfEnabled: employee.pfEnabled,
      noticePeriodDays: employee.noticePeriodDays,
      overrides: {
        ...overrides,
        joiningDate: overrides.joiningDate ?? joinedStr ?? input.issuedAt,
        workLocation: overrides.workLocation ?? input.branchName ?? employee.workLocation ?? undefined,
        candidateAddress:
          (typeof overrides.candidateAddress === 'string' && overrides.candidateAddress.trim()) ||
          input.employeeAddress?.trim() ||
          employee.address?.trim() ||
          undefined,
      },
    });

    const html = await renderEmployeeLetterHtml(letterType, data);
    const salary = computeEmployeeLetterSalary(data);

    return {
      letterType,
      status,
      refNo,
      html,
      data,
      salary,
      missingFields,
      fileName: `${letterType}-${employeeCode}.pdf`,
      employee: { id: employeeId, fullName: employeeName, employeeCode },
    };
  }

  async saveEmployeeLetterOverrides(
    tenantId: string,
    employeeId: string,
    letterType: HrmLetterType,
    patch: Record<string, unknown>,
  ) {
    await this.assertEmployee(tenantId, employeeId);
    const prismaType = letterType === 'offer' ? 'OFFER' : 'APPOINTMENT';
    let existing: Awaited<
      ReturnType<typeof this.prisma.manufactureEmployeeLetter.findUnique>
    > = null;
    try {
      existing = await this.prisma.manufactureEmployeeLetter.findUnique({
        where: {
          tenantId_employeeId_letterType: {
            tenantId,
            employeeId,
            letterType: prismaType,
          },
        },
      });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'P2021' && code !== '42P01') throw err;
    }
    if (existing?.status === 'ISSUED') {
      throw new ConflictException('Letter is issued — create a new revision from web HR if needed');
    }

    const prev =
      existing?.overrides && typeof existing.overrides === 'object' && !Array.isArray(existing.overrides)
        ? (existing.overrides as Record<string, unknown>)
        : {};
    const overrides = { ...prev, ...patch };

    const row = await this.prisma.manufactureEmployeeLetter.upsert({
      where: {
        tenantId_employeeId_letterType: {
          tenantId,
          employeeId,
          letterType: prismaType,
        },
      },
      create: {
        tenantId,
        employeeId,
        letterType: prismaType,
        status: 'DRAFT',
        overrides: overrides as object,
      },
      update: {
        overrides: overrides as object,
      },
    });

    return { letterType, status: row.status, overrides: row.overrides };
  }

  private computeLetterMissingFields(
    letterType: HrmLetterType,
    employee: {
      designation?: string | null;
      designationId?: string | null;
      department?: string | null;
      departmentId?: string | null;
      joinedAt?: Date | null;
      email?: string | null;
      address?: string | null;
      workLocation?: string | null;
    },
    payrollCtc: number,
    overrides: Record<string, unknown>,
  ): Array<{ code: string; label: string }> {
    const missing: Array<{ code: string; label: string }> = [];
    const hasDesignation = Boolean(employee.designation?.trim() || employee.designationId);
    const hasDepartment = Boolean(employee.department?.trim() || employee.departmentId);
    const hasCtc =
      payrollCtc > 0 || (typeof overrides.ctc === 'number' && Number(overrides.ctc) > 0);
    const hasJoining =
      Boolean(employee.joinedAt) ||
      (typeof overrides.joiningDate === 'string' && overrides.joiningDate.trim().length > 0);

    if (!hasDesignation) missing.push({ code: 'designation', label: 'Designation' });
    if (!hasDepartment) missing.push({ code: 'department', label: 'Department' });
    if (!hasCtc) missing.push({ code: 'ctc', label: 'Annual CTC (₹)' });
    if (letterType === 'offer' && !hasJoining) {
      missing.push({ code: 'joiningDate', label: 'Expected joining date' });
    }
    if (letterType === 'appointment' && !employee.joinedAt) {
      missing.push({ code: 'joinedAt', label: 'Date joined (HR profile)' });
    }
    if (!employee.email?.trim() && !(typeof overrides.candidateEmail === 'string' && overrides.candidateEmail.trim())) {
      missing.push({ code: 'email', label: 'Email' });
    }
    if (
      !employee.address?.trim() &&
      !(typeof overrides.candidateAddress === 'string' && overrides.candidateAddress.trim())
    ) {
      missing.push({ code: 'address', label: 'Postal address (for letter)' });
    }
    if (
      !employee.workLocation?.trim() &&
      !(typeof overrides.workLocation === 'string' && overrides.workLocation.trim())
    ) {
      missing.push({ code: 'workLocation', label: 'Work location' });
    }
    return missing;
  }

  async exportEmployeeLetterPdf(
    tenantId: string,
    employeeId: string,
    letterType: HrmLetterType,
    retailBranchId?: string,
    webOrigin?: string,
  ) {
    const built = await this.buildEmployeeLetter(
      tenantId,
      employeeId,
      letterType,
      retailBranchId,
      webOrigin,
    );
    const buffer = await generateEmployeeLetterPdfBuffer(letterType, built.data);
    return { buffer, fileName: built.fileName };
  }

  private async assertEmployee(tenantId: string, employeeId: string) {
    const e = await this.prisma.manufactureEmployee.findFirst({ where: { id: employeeId, tenantId } });
    if (!e) throw new NotFoundException('Employee not found');
    return e;
  }
}

export type EmployeeInputDto = {
  fullName: string;
  mobile?: string;
  email?: string;
  enableLoginAccess?: boolean;
  designation?: string;
  department?: string;
  departmentId?: string;
  designationId?: string;
  shiftId?: string;
  roleCode?: string;
  userId?: string;
  employeeType?: string;
  wageType?: string;
  dailyWage?: number;
  monthlySalary?: number;
  salaryBasic?: number;
  salaryHra?: number;
  salaryTa?: number;
  salaryDa?: number;
  tdsRatePct?: number;
  incentiveEligible?: boolean;
  incentivePaySeparately?: boolean;
  isFieldStaff?: boolean;
  workLocation?: string;
  territory?: string;
  address?: string;
  dateOfBirth?: string;
  panNo?: string;
  aadhaarNo?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankIfsc?: string;
  noticePeriodDays?: number;
  probationEndDate?: string;
  agreementStartDate?: string;
  agreementEndDate?: string;
  pfEnabled?: boolean;
  esiEnabled?: boolean;
  emergencyContact?: string;
  emergencyMobile?: string;
  joinedAt?: string;
  resignedAt?: string;
  lastWorkingDate?: string;
  warehouseAssignments?: Array<{ warehouseId: string; staffRole: string; isPrimary?: boolean }>;
  workPlacement?: string;
  legalEntityId?: string;
};
