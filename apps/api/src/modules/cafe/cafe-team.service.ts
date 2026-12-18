import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EntityStatus, UserType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InviteCafeStaffDto, UpdateCafeTeamUserDto } from './dto/cafe.dto';

export const CAFE_ROLE_DEFS: Record<
  string,
  { name: string; permissions: string[] }
> = {
  CAFE_MANAGER: {
    name: 'Cafe Manager',
    permissions: [
      'cafe.read',
      'cafe.manage',
      'cafe.billing',
      'cafe.passes',
      'cafe.inventory',
      'cafe.staff',
      'cafe.purchase.read',
      'cafe.purchase.create',
      'cafe.purchase.approve',
      'cafe.purchase.receive',
      'cafe.cash.read',
      'cafe.cash.manage',
      'cafe.cash.approve',
      'cafe.expense.read',
      'cafe.expense.manage',
      'cafe.expense.approve',
      'tenant.read',
      'identity.user.create',
      'identity.user.read',
      'accounting.gstr1.read',
      'accounting.ca.manage',
    ],
  },
  CAFE_COUNTER: {
    name: 'Counter Staff',
    permissions: ['cafe.read', 'cafe.billing', 'cafe.passes', 'cafe.cash.read', 'cafe.cash.manage'],
  },
  CAFE_KITCHEN: {
    name: 'Kitchen Staff',
    permissions: ['cafe.read'],
  },
};

const INVITABLE_CAFE_ROLES = [...Object.keys(CAFE_ROLE_DEFS), 'TENANT_ADMIN', 'ACCOUNTANT'];

@Injectable()
export class CafeTeamService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureCafeRoles(tenantId: string) {
    const permRows = await this.prisma.permission.findMany({
      where: {
        code: {
          in: [...new Set(Object.values(CAFE_ROLE_DEFS).flatMap((r) => r.permissions))],
        },
      },
    });
    const permByCode = new Map(permRows.map((p) => [p.code, p.id]));

    const roles: Array<{ code: string; id: string; name: string; permissions: string[] }> = [];
    for (const [code, def] of Object.entries(CAFE_ROLE_DEFS)) {
      let role = await this.prisma.role.findFirst({
        where: { tenantId, code, deletedAt: null },
      });
      if (!role) {
        role = await this.prisma.role.create({
          data: { tenantId, code, name: def.name, isSystem: true },
        });
      }
      for (const perm of def.permissions) {
        const pid = permByCode.get(perm);
        if (!pid) continue;
        await this.prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: pid } },
          update: {},
          create: { roleId: role.id, permissionId: pid },
        });
      }
      roles.push({ code, id: role.id, name: def.name, permissions: def.permissions });
    }
    return { roles };
  }

  async listRoles(tenantId: string) {
    await this.ensureCafeRoles(tenantId);
    const roles = await this.prisma.role.findMany({
      where: {
        tenantId,
        deletedAt: null,
        code: { in: [...Object.keys(CAFE_ROLE_DEFS), 'TENANT_ADMIN', 'ACCOUNTANT'] },
      },
      include: {
        rolePermissions: { include: { permission: { select: { code: true } } } },
      },
      orderBy: { name: 'asc' },
    });
    return {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        permissions: r.rolePermissions.map((rp) => rp.permission.code),
      })),
    };
  }

  async listTeam(tenantId: string) {
    const users = await this.prisma.user.findMany({
      where: { tenantId, deletedAt: null, userType: UserType.TENANT },
      select: {
        id: true,
        email: true,
        mobile: true,
        firstName: true,
        lastName: true,
        status: true,
        lastLoginAt: true,
        userRoles: {
          include: { role: { select: { code: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return {
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        mobile: u.mobile,
        firstName: u.firstName,
        lastName: u.lastName,
        status: u.status,
        lastLoginAt: u.lastLoginAt,
        roles: u.userRoles.map((ur) => ({ code: ur.role.code, name: ur.role.name })),
      })),
    };
  }

  async inviteStaff(tenantId: string, dto: InviteCafeStaffDto, createdBy?: string) {
    await this.ensureCafeRoles(tenantId);

    if (!INVITABLE_CAFE_ROLES.includes(dto.roleCode)) {
      throw new BadRequestException(`Unknown role: ${dto.roleCode}`);
    }
    const role = await this.prisma.role.findFirst({
      where: { tenantId, code: dto.roleCode, deletedAt: null },
    });
    if (!role) throw new BadRequestException(`Unknown role: ${dto.roleCode}`);

    const email = dto.email.trim().toLowerCase();
    const mobile = dto.mobile.trim();
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new BadRequestException('Invalid mobile');
    }
    if (!/^\d{4,6}$/.test(dto.mpin)) {
      throw new BadRequestException('MPIN must be 4–6 digits');
    }

    const existingMobile = await this.prisma.user.findFirst({
      where: { mobile, deletedAt: null },
    });
    if (existingMobile && existingMobile.tenantId !== tenantId) {
      throw new ConflictException('Mobile registered elsewhere');
    }

    let user = existingMobile;
    if (!user) {
      const passwordHash = await bcrypt.hash(dto.password ?? 'Staff@12345', 12);
      const mpinHash = await bcrypt.hash(dto.mpin, 12);
      user = await this.prisma.user.create({
        data: {
          tenantId,
          email,
          mobile,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName?.trim() ?? '',
          passwordHash,
          mpinHash,
          userType: UserType.TENANT,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
      });
    }

    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id, createdBy },
    });

    if (dto.linkStaffRecord !== false) {
      const existingStaff = await this.prisma.cafeStaff.findFirst({
        where: { tenantId, mobile },
      });
      if (!existingStaff) {
        await this.prisma.cafeStaff.create({
          data: {
            tenantId,
            name: `${dto.firstName} ${dto.lastName ?? ''}`.trim(),
            mobile,
            role: dto.roleCode.replace('CAFE_', ''),
          },
        });
      }
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        mobile: user.mobile,
        firstName: user.firstName,
        roleCode: dto.roleCode,
      },
      message: 'Staff user ready — login with mobile + MPIN',
    };
  }

  async updateUser(tenantId: string, userId: string, dto: UpdateCafeTeamUserDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
    });
    if (!user) throw new NotFoundException('User not found');

    const prevMobile = user.mobile;

    if (dto.mobile?.trim()) {
      const mobile = dto.mobile.trim();
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        throw new BadRequestException('mobile must be a valid 10-digit Indian number');
      }
      const clash = await this.prisma.user.findFirst({
        where: { mobile, deletedAt: null, id: { not: userId } },
      });
      if (clash) throw new ConflictException('Mobile already in use');
    }

    if (dto.email?.trim()) {
      const email = dto.email.trim().toLowerCase();
      const clash = await this.prisma.user.findFirst({
        where: { email, deletedAt: null, id: { not: userId } },
      });
      if (clash) throw new ConflictException('Email already in use');
    }

    const data: Record<string, unknown> = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.mobile !== undefined) data.mobile = dto.mobile.trim();
    if (dto.mpin) {
      if (!/^\d{4,6}$/.test(dto.mpin)) {
        throw new BadRequestException('mpin must be 4–6 digits');
      }
      data.mpinHash = await bcrypt.hash(dto.mpin, 12);
    }
    if (dto.password) {
      if (dto.password.length < 8) {
        throw new BadRequestException('password must be at least 8 characters');
      }
      data.passwordHash = await bcrypt.hash(dto.password, 12);
    }

    if (Object.keys(data).length > 0) {
      await this.prisma.user.update({ where: { id: userId }, data });
    }

    let roleCode = dto.roleCode;
    if (roleCode) {
      if (!INVITABLE_CAFE_ROLES.includes(roleCode)) {
        throw new BadRequestException(`Role must be one of: ${INVITABLE_CAFE_ROLES.join(', ')}`);
      }
      const role = await this.prisma.role.findFirst({
        where: { tenantId, code: roleCode, deletedAt: null },
      });
      if (!role) throw new BadRequestException('Unknown role');
      await this.prisma.userRole.deleteMany({ where: { userId } });
      await this.prisma.userRole.create({
        data: { userId, roleId: role.id },
      });
    } else if (user.userRoles[0]?.role?.code) {
      roleCode = user.userRoles[0].role.code;
    }

    const nextMobile = (dto.mobile?.trim() || user.mobile || '').trim();
    const staffPatch: { mobile?: string; role?: string; name?: string } = {};
    if (dto.mobile !== undefined && nextMobile !== prevMobile) staffPatch.mobile = nextMobile;
    if (roleCode?.startsWith('CAFE_')) staffPatch.role = roleCode.replace('CAFE_', '');
    if (dto.firstName !== undefined || dto.lastName !== undefined) {
      const u = await this.prisma.user.findUnique({ where: { id: userId } });
      if (u) staffPatch.name = `${u.firstName} ${u.lastName ?? ''}`.trim();
    }
    if (Object.keys(staffPatch).length > 0) {
      const staff = await this.prisma.cafeStaff.findFirst({
        where: { tenantId, mobile: prevMobile },
      });
      if (staff) {
        await this.prisma.cafeStaff.update({ where: { id: staff.id }, data: staffPatch });
      }
    }

    const updated = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { userRoles: { include: { role: { select: { code: true, name: true } } } } },
    });
    return { user: updated, message: 'User updated' };
  }

  async deactivateUser(tenantId: string, userId: string, actorId?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    if (actorId && actorId === userId) {
      throw new BadRequestException('You cannot remove your own login');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date(), status: EntityStatus.INACTIVE },
    });
    await this.prisma.userRole.deleteMany({ where: { userId } });
    return { ok: true, message: 'User access removed' };
  }
}
