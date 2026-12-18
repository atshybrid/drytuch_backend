import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { EntityStatus, UserType } from '@gumasta/database';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma/prisma.service';
import { syncUserOrgFromEmployee } from './manufacturing-hrm-org-sync.util';
import { mfgCatalogRoleMeta, MFG_ROLE_LOGIN_PERMISSIONS } from './mfg-role-login-permissions.util';
import { assertEmployeeMobileAvailable } from './manufacturing-hrm-mobile.util';

const DEFAULT_EMPLOYEE_ROLE = 'MFG_EMPLOYEE';
const BRANCH_MANAGER_ROLE = 'MFG_BRANCH_MANAGER';
const BRANCH_ATTENDANCE_ROLE = 'MFG_BRANCH_ATTENDANCE';
/** Counter / biller mobile desk (MFG_EMPLOYEE + outlet SALES duty) */
const EMPLOYEE_LOGIN_PERMISSIONS = [
  'manufacture.read',
  'manufacture.hrm.attendance.self',
  'manufacture.hrm.leave.self',
  'manufacture.branch.sales',
  'manufacture.branch.stock_request',
  'manufacture.expense.manage',
];
const BRANCH_MANAGER_PERMISSIONS = [
  'manufacture.read',
  'manufacture.branch.sales',
  'manufacture.branch.stock_request',
  'manufacture.branch.manage',
  'manufacture.expense.manage',
  'manufacture.hrm.read',
  'manufacture.hrm.attendance.self',
  'manufacture.hrm.leave.self',
];
const BRANCH_ATTENDANCE_PERMISSIONS = [
  'manufacture.read',
  'manufacture.hrm.attendance.self',
  'manufacture.hrm.leave.self',
];

@Injectable()
export class ManufacturingHrmTeamService {
  constructor(private readonly prisma: PrismaService) {}

  /** Reuse existing tenant login row — avoids duplicate email on employee mobile/email change. */
  async findLoginUserForEmployee(
    tenantId: string,
    employee: { id: string; userId?: string | null; email?: string | null },
    mobile10: string,
    dtoEmail?: string,
  ) {
    if (employee.userId) {
      const byId = await this.prisma.user.findFirst({
        where: { id: employee.userId, tenantId, deletedAt: null },
      });
      if (byId) return byId;
    }
    if (/^[6-9]\d{9}$/.test(mobile10)) {
      const byMobile = await this.prisma.user.findFirst({
        where: { tenantId, mobile: mobile10, deletedAt: null },
      });
      if (byMobile) {
        const hijack = await this.prisma.manufactureEmployee.findFirst({
          where: {
            tenantId,
            userId: byMobile.id,
            isActive: true,
            NOT: { id: employee.id },
          },
          select: { fullName: true, employeeCode: true },
        });
        if (!hijack) return byMobile;
      }
    }
    const emailCandidates = [
      dtoEmail?.trim().toLowerCase(),
      employee.email?.trim().toLowerCase(),
      this.defaultEmployeeLoginEmail(employee.id, tenantId),
    ].filter(Boolean) as string[];
    for (const candidate of emailCandidates) {
      const byEmail = await this.prisma.user.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          email: { equals: candidate, mode: 'insensitive' },
        },
      });
      if (byEmail) return byEmail;
    }
    return null;
  }

  /** Globally unique — avoids duplicate placeholder emails across employees. */
  private defaultEmployeeLoginEmail(employeeId: string, tenantId: string) {
    return `emp.${employeeId}@mfg.${tenantId.replace(/-/g, '')}.internal`;
  }

  private async resolveEmployeeLoginEmail(
    tenantId: string,
    employeeId: string,
    dtoEmail?: string,
    employeeEmail?: string | null,
  ) {
    const candidates = [dtoEmail?.trim().toLowerCase(), employeeEmail?.trim().toLowerCase()].filter(
      Boolean,
    ) as string[];
    for (const email of candidates) {
      const taken = await this.prisma.user.findFirst({
        where: { email, deletedAt: null },
      });
      if (!taken) return email;
    }
    const fallback = this.defaultEmployeeLoginEmail(employeeId, tenantId);
    const fallbackTaken = await this.prisma.user.findFirst({
      where: { email: fallback, deletedAt: null },
    });
    if (!fallbackTaken) return fallback;
    return `emp.${employeeId}.${Date.now()}@mfg.${tenantId.replace(/-/g, '')}.internal`;
  }

  private async ensureRoleWithPermissions(
    tenantId: string,
    code: string,
    name: string,
    description: string,
    permissionCodes: string[],
  ) {
    const existing = await this.prisma.role.findFirst({
      where: { tenantId, code, deletedAt: null },
    });
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });
    const role =
      existing ??
      (await this.prisma.role.create({
        data: {
          tenantId,
          name,
          code,
          description,
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      }));

    for (const perm of perms) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }

    return role;
  }

  private async ensureEmployeeLoginRole(tenantId: string) {
    return this.ensureRoleWithPermissions(
      tenantId,
      DEFAULT_EMPLOYEE_ROLE,
      'Employee',
      'Branch counter — sales, attendance, personal expenses',
      EMPLOYEE_LOGIN_PERMISSIONS,
    );
  }

  /** Re-apply login role permissions after deploy (existing tenants). */
  async refreshHrmLoginRolePermissions(tenantId: string) {
    await this.ensureHrmLoginRoles(tenantId);
    for (const code of Object.keys(MFG_ROLE_LOGIN_PERMISSIONS)) {
      await this.ensureCatalogLoginRole(tenantId, code);
    }
    return { ok: true };
  }

  private async ensureBranchManagerRole(tenantId: string) {
    return this.ensureRoleWithPermissions(
      tenantId,
      BRANCH_MANAGER_ROLE,
      'Branch Manager',
      'Retail branch desk — sales, stock, team & settings (no company HQ)',
      BRANCH_MANAGER_PERMISSIONS,
    );
  }

  private async ensureBranchAttendanceRole(tenantId: string) {
    return this.ensureRoleWithPermissions(
      tenantId,
      BRANCH_ATTENDANCE_ROLE,
      'Branch staff (attendance)',
      'Outlet team — mobile attendance & leave only',
      BRANCH_ATTENDANCE_PERMISSIONS,
    );
  }

  /** Align login role + JWT permissions with outlet duty (manager / biller / attendance-only). */
  async syncBranchOutletLoginRole(
    tenantId: string,
    employeeId: string,
    staffRole: string,
    createdBy?: string,
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId, isActive: true },
      select: { id: true, userId: true, roleCode: true },
    });
    if (!employee?.userId) return;

    const duty = staffRole.trim().toUpperCase();
    let roleCode = DEFAULT_EMPLOYEE_ROLE;
    if (duty === 'MANAGER') roleCode = BRANCH_MANAGER_ROLE;
    else if (duty === 'ASSISTANT') roleCode = BRANCH_ATTENDANCE_ROLE;
    else if (duty === 'SALES') roleCode = DEFAULT_EMPLOYEE_ROLE;

    if (duty === 'MANAGER') await this.ensureBranchManagerRole(tenantId);
    else if (duty === 'ASSISTANT') await this.ensureBranchAttendanceRole(tenantId);
    else await this.ensureEmployeeLoginRole(tenantId);

    await this.syncUserRole(tenantId, employee.userId, roleCode, createdBy);
    if (employee.roleCode !== roleCode) {
      await this.prisma.manufactureEmployee.update({
        where: { id: employeeId },
        data: { roleCode },
      });
    }
  }

  /** Create catalog login role + permissions when tenant never ran manufacturing role SQL. */
  private async ensureCatalogLoginRole(tenantId: string, roleCode: string) {
    const code = roleCode.trim();
    if (code === DEFAULT_EMPLOYEE_ROLE) return this.ensureEmployeeLoginRole(tenantId);
    if (code === BRANCH_MANAGER_ROLE) return this.ensureBranchManagerRole(tenantId);
    if (code === BRANCH_ATTENDANCE_ROLE) return this.ensureBranchAttendanceRole(tenantId);
    const meta = mfgCatalogRoleMeta(code);
    if (!meta) return null;
    return this.ensureRoleWithPermissions(
      tenantId,
      code,
      meta.name,
      meta.description,
      meta.permissions,
    );
  }

  /** Ensures roles shown on HRM employee login dropdown exist for the tenant. */
  async ensureHrmLoginRoles(tenantId: string) {
    await this.ensureEmployeeLoginRole(tenantId);
    await this.ensureBranchManagerRole(tenantId);
  }

  async inviteEmployeeUser(
    tenantId: string,
    employeeId: string,
    dto: { email?: string; mobile: string; mpin?: string; password?: string; roleCode?: string },
    createdBy?: string,
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId },
    });
    if (!employee) throw new BadRequestException('Employee not found');

    const roleCode = dto.roleCode?.trim() || DEFAULT_EMPLOYEE_ROLE;
    let role = await this.prisma.role.findFirst({
      where: { tenantId, code: roleCode, deletedAt: null },
    });
    if (!role) {
      role = await this.ensureCatalogLoginRole(tenantId, roleCode);
    }
    if (!role) throw new BadRequestException(`Unknown role: ${roleCode}`);

    const email = await this.resolveEmployeeLoginEmail(
      tenantId,
      employeeId,
      dto.email,
      employee.email,
    );
    const { mobile10: mobile } = await assertEmployeeMobileAvailable(
      this.prisma,
      tenantId,
      dto.mobile,
      { employeeId, forLogin: true },
    );

    const mpin = (dto.mpin?.trim() || mobile.slice(-4)).replace(/\D/g, '');
    if (!/^\d{4,6}$/.test(mpin)) {
      throw new BadRequestException('MPIN must be 4–6 digits');
    }
    /** Desk + mobile: default is last 4 of mobile — no forced change sheet on first login. */
    const mpinMustChange = false;
    const isDefaultMpin = !dto.mpin?.trim() || mpin === mobile.slice(-4);

    const mpinHash = await bcrypt.hash(mpin, 12);
    let user = await this.findLoginUserForEmployee(tenantId, employee, mobile, dto.email);
    if (!user) {
      const existingMobile = await this.prisma.user.findFirst({
        where: { tenantId, mobile, deletedAt: null },
      });
      if (existingMobile) {
        const linkedElsewhere = await this.prisma.manufactureEmployee.findFirst({
          where: {
            tenantId,
            userId: existingMobile.id,
            isActive: true,
            NOT: { id: employeeId },
          },
        });
        if (linkedElsewhere) {
          throw new ConflictException(
            'This mobile is already linked to another employee login in your company',
          );
        }
        user = existingMobile;
      }
    }
    if (!user) {
      const emailTaken = await this.prisma.user.findFirst({
        where: { deletedAt: null, email: { equals: email, mode: 'insensitive' } },
      });
      if (emailTaken) {
        if (emailTaken.tenantId !== tenantId) {
          throw new ConflictException('Login email registered on another company account');
        }
        user = emailTaken;
      }
    }
    if (!user) {
      const passwordHash = await bcrypt.hash(dto.password ?? 'Staff@12345', 12);
      const parts = employee.fullName.trim().split(/\s+/);
      user = await this.prisma.user.create({
        data: {
          tenantId,
          email,
          mobile,
          firstName: parts[0] ?? employee.fullName,
          lastName: parts.slice(1).join(' '),
          passwordHash,
          mpinHash,
          mpinMustChange,
          userType: UserType.TENANT,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
      });
    } else {
      const mobileClash = await this.prisma.user.findFirst({
        where: { tenantId, mobile, deletedAt: null, NOT: { id: user.id } },
      });
      if (mobileClash) {
        throw new ConflictException('This mobile is already used by another app login in your company');
      }
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          mobile,
          email: user.email || email,
          mpinHash,
          mpinMustChange,
          updatedBy: createdBy,
        },
      });
    }

    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id, createdBy },
    });

    await this.prisma.manufactureEmployee.update({
      where: { id: employeeId },
      data: { userId: user.id, roleCode, mobile },
    });

    await syncUserOrgFromEmployee(this.prisma, tenantId, employeeId);

    return {
      user: {
        id: user.id,
        email: user.email,
        mobile: user.mobile,
        roleCode,
      },
      defaultMpin: isDefaultMpin ? mpin : undefined,
      message: isDefaultMpin
        ? `Login ready — mobile ${mobile}, MPIN ${mpin} (last 4 digits of mobile)`
        : 'Employee linked — login with mobile + MPIN',
    };
  }

  /** Update identity user role when employee roleCode changes. */
  async syncUserRole(tenantId: string, userId: string, roleCode: string, createdBy?: string) {
    const code = roleCode.trim();
    if (!code) return;
    let role = await this.prisma.role.findFirst({
      where: { tenantId, code, deletedAt: null },
    });
    if (!role) {
      role = await this.ensureCatalogLoginRole(tenantId, code);
    }
    if (!role) return;

    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      update: {},
      create: { userId, roleId: role.id, createdBy },
    });
  }
}
