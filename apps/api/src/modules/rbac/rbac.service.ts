import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { RbacRepository } from './repositories/rbac.repository';
import {
  CreateRoleDto,
  UpdateRoleDto,
  AssignPermissionsDto,
  AssignRoleDto,
  RbacPaginationDto,
} from './dto/rbac.dto';

@Injectable()
export class RbacService {
  constructor(private readonly rbacRepository: RbacRepository) {}

  async createRole(dto: CreateRoleDto, createdBy?: string) {
    return this.rbacRepository.createRole({ ...dto, createdBy });
  }

  async findRoles(query: RbacPaginationDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const tenantId = query.tenantId ?? null;
    const [data, total] = await Promise.all([
      this.rbacRepository.findRoles(tenantId, skip, limit),
      this.rbacRepository.countRoles(tenantId),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findRole(id: string) {
    const role = await this.rbacRepository.findRoleById(id);
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async updateRole(id: string, dto: UpdateRoleDto, updatedBy?: string) {
    const role = await this.findRole(id);
    if (role.isSystem) throw new BadRequestException('Cannot modify system role');
    return this.rbacRepository.updateRole(id, dto, updatedBy);
  }

  async deleteRole(id: string, updatedBy?: string) {
    const role = await this.findRole(id);
    if (role.isSystem) throw new BadRequestException('Cannot delete system role');
    return this.rbacRepository.softDeleteRole(id, updatedBy);
  }

  async getAllPermissions() {
    return this.rbacRepository.findAllPermissions();
  }

  async getPermissionsByModule(module: string) {
    return this.rbacRepository.findPermissionsByModule(module);
  }

  async assignPermissions(roleId: string, dto: AssignPermissionsDto, createdBy?: string) {
    await this.findRole(roleId);
    await this.rbacRepository.assignPermissions(roleId, dto.permissionIds, createdBy);
    return this.findRole(roleId);
  }

  async assignRoleToUser(dto: AssignRoleDto, createdBy?: string) {
    return this.rbacRepository.assignRoleToUser(dto.userId, dto.roleId, createdBy);
  }

  async removeRoleFromUser(userId: string, roleId: string) {
    return this.rbacRepository.removeRoleFromUser(userId, roleId);
  }

  async getUserRoles(userId: string) {
    return this.rbacRepository.findUserRoles(userId);
  }
}
