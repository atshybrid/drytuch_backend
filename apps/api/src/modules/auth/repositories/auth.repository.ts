import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: this.userInclude,
    });
  }

  findUsersByMobile(mobile: string) {
    return this.prisma.user.findMany({
      where: { mobile, deletedAt: null },
      include: this.userInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  findUserByMobile(mobile: string, tenantId?: string | null) {
    if (tenantId) {
      return this.prisma.user.findFirst({
        where: { mobile, tenantId, deletedAt: null },
        include: this.userInclude,
      });
    }
    return this.prisma.user.findFirst({
      where: { mobile, deletedAt: null },
      include: this.userInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  private readonly userInclude = {
    userRoles: {
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
      },
    },
    tenant: {
      include: { industry: true },
    },
    businessUnit: true,
    branch: true,
  } as const;

  findUserById(id: string) {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: this.userInclude,
    });
  }

  createRefreshToken(userId: string, token: string, expiresAt: Date) {
    return this.prisma.refreshToken.create({
      data: { userId, token, expiresAt },
    });
  }

  findRefreshToken(token: string) {
    return this.prisma.refreshToken.findFirst({
      where: { token, revokedAt: null },
      include: { user: true },
    });
  }

  revokeRefreshToken(token: string) {
    return this.prisma.refreshToken.update({
      where: { token },
      data: { revokedAt: new Date() },
    });
  }

  revokeAllUserTokens(userId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  updateLastLogin(userId: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }

  createLoginLog(data: {
    userId: string;
    tenantId?: string;
    ipAddress?: string;
    userAgent?: string;
    success: boolean;
  }) {
    return this.prisma.loginLog.create({ data });
  }

  extractPermissions(
    userRoles: Array<{
      role: {
        rolePermissions: Array<{ permission: { code: string } }>;
      };
    }>,
  ): string[] {
    const permissions = new Set<string>();
    for (const ur of userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissions.add(rp.permission.code);
      }
    }
    return Array.from(permissions);
  }

  extractRoles(
    userRoles: Array<{
      role: { id: string; code: string; name: string };
    }>,
  ) {
    return userRoles.map((ur) => ({
      id: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
    }));
  }
}
