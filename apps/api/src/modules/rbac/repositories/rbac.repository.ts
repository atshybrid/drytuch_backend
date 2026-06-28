import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

@Injectable()
export class RbacRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  // Roles
  createRole(data: {
    name: string;
    code: string;
    description?: string;
    tenantId?: string;
    isSystem?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.role.create({ data });
  }

  findRoles(tenantId: string | null, skip: number, take: number) {
    return this.prisma.role.findMany({
      where: { tenantId, ...this.notDeleted },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
      },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  countRoles(tenantId: string | null) {
    return this.prisma.role.count({ where: { tenantId, ...this.notDeleted } });
  }

  findRoleById(id: string) {
    return this.prisma.role.findFirst({
      where: { id, ...this.notDeleted },
      include: {
        rolePermissions: { include: { permission: true } },
        userRoles: { include: { user: true } },
      },
    });
  }

  updateRole(id: string, data: object, updatedBy?: string) {
    return this.prisma.role.update({ where: { id }, data: { ...data, updatedBy } });
  }

  softDeleteRole(id: string, updatedBy?: string) {
    return this.prisma.role.update({
      where: { id },
      data: { deletedAt: new Date(), updatedBy },
    });
  }

  // Permissions
  findAllPermissions() {
    return this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] });
  }

  findPermissionsByModule(module: string) {
    return this.prisma.permission.findMany({
      where: { module },
      orderBy: { code: 'asc' },
    });
  }

  // Role Permissions
  assignPermissions(roleId: string, permissionIds: string[], createdBy?: string) {
    return this.prisma.$transaction(
      permissionIds.map((permissionId) =>
        this.prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId, permissionId } },
          update: {},
          create: { roleId, permissionId, createdBy },
        }),
      ),
    );
  }

  removePermission(roleId: string, permissionId: string) {
    return this.prisma.rolePermission.delete({
      where: { roleId_permissionId: { roleId, permissionId } },
    });
  }

  // User Roles
  assignRoleToUser(userId: string, roleId: string, createdBy?: string) {
    return this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId } },
      update: {},
      create: { userId, roleId, createdBy },
    });
  }

  removeRoleFromUser(userId: string, roleId: string) {
    return this.prisma.userRole.delete({
      where: { userId_roleId: { userId, roleId } },
    });
  }

  findUserRoles(userId: string) {
    return this.prisma.userRole.findMany({
      where: { userId },
      include: {
        role: {
          include: { rolePermissions: { include: { permission: true } } },
        },
      },
    });
  }
}
