import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EntityStatus, UserType } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';

const ACCOUNTANT_PERMISSION_CODES = [
  'accounting.gstr1.read',
  'accounting.gstr1.export',
  'tenant.read',
  'salon.read',
  'workspace.read',
  'sales.invoice.read',
];

export type InviteAccountantDto = {
  email: string;
  mobile: string;
  password: string;
  mpin?: string;
  firstName: string;
  lastName?: string;
};

@Injectable()
export class TenantTeamService {
  constructor(private readonly prisma: PrismaService) {}

  async listAccountants(tenantId: string) {
    const role = await this.prisma.role.findFirst({
      where: { tenantId, code: 'ACCOUNTANT', deletedAt: null },
      select: { id: true },
    });
    if (!role) return { users: [] };

    const rows = await this.prisma.userRole.findMany({
      where: {
        roleId: role.id,
        user: { tenantId, deletedAt: null },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            mobile: true,
            firstName: true,
            lastName: true,
            status: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      users: rows.map((r) => ({
        ...r.user,
        roleCode: 'ACCOUNTANT',
      })),
    };
  }

  async inviteAccountant(
    tenantId: string,
    dto: InviteAccountantDto,
    createdBy?: string,
  ) {
    const email = dto.email.trim().toLowerCase();
    const mobile = dto.mobile.trim();
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new BadRequestException('mobile must be a valid 10-digit Indian number');
    }
    const mpin = (dto.mpin?.trim() || mobile.slice(-4)).trim();
    if (!/^\d{4,6}$/.test(mpin)) {
      throw new BadRequestException('mpin must be 4–6 digits (default: last 4 of mobile)');
    }
    if (dto.password.length < 8) {
      throw new BadRequestException('password must be at least 8 characters');
    }

    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { id: true, businessName: true },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const existingEmail = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
    if (existingEmail && existingEmail.tenantId !== tenantId) {
      throw new ConflictException('Email already registered to another account');
    }
    if (existingEmail && existingEmail.tenantId === tenantId) {
      const role = await this.ensureAccountantRole(tenantId, tenant.businessName);
      await this.prisma.userRole.upsert({
        where: { userId_roleId: { userId: existingEmail.id, roleId: role.id } },
        update: {},
        create: { userId: existingEmail.id, roleId: role.id, createdBy },
      });
      return {
        invited: true,
        existing: true,
        user: {
          id: existingEmail.id,
          email: existingEmail.email,
          mobile: existingEmail.mobile,
          firstName: existingEmail.firstName,
          lastName: existingEmail.lastName,
        },
        message: 'Existing user linked to ACCOUNTANT role',
      };
    }

    const existingMobile = await this.prisma.user.findFirst({
      where: { mobile, deletedAt: null },
    });
    if (existingMobile) {
      throw new ConflictException('Mobile number already registered');
    }

    const role = await this.ensureAccountantRole(tenantId, tenant.businessName);
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const mpinHash = await bcrypt.hash(mpin, 12);

    const user = await this.prisma.user.create({
      data: {
        email,
        mobile,
        passwordHash,
        mpinHash,
        firstName: dto.firstName.trim(),
        lastName: (dto.lastName ?? 'CA').trim(),
        tenantId,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        createdBy,
      },
    });

    await this.prisma.userRole.create({
      data: { userId: user.id, roleId: role.id, createdBy },
    });

    return {
      invited: true,
      existing: false,
      user: {
        id: user.id,
        email: user.email,
        mobile: user.mobile,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      credentials: {
        email,
        password: dto.password,
        mobile,
        mpin: mpin,
        portalUrl: '/login',
      },
      message: 'CA login created — they can sign in at /login and open GST reports',
    };
  }

  async ensureAccountantRole(tenantId: string, businessName: string) {
    let role = await this.prisma.role.findFirst({
      where: { tenantId, code: 'ACCOUNTANT', deletedAt: null },
    });
    if (!role) {
      role = await this.prisma.role.create({
        data: {
          tenantId,
          name: 'Accountant / CA',
          code: 'ACCOUNTANT',
          description: `CA portal for ${businessName} — GSTR-1 view & export`,
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }

    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: ACCOUNTANT_PERMISSION_CODES } },
    });
    for (const perm of permissions) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
    return role;
  }
}
