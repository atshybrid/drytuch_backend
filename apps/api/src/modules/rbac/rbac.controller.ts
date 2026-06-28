import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RbacService } from './rbac.service';
import {
  CreateRoleDto,
  UpdateRoleDto,
  AssignPermissionsDto,
  AssignRoleDto,
  RbacPaginationDto,
} from './dto/rbac.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('RBAC')
@ApiBearerAuth()
@Controller('rbac')
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Post('roles')
  @RequirePermissions('identity.role.create')
  @ApiOperation({ summary: 'Create role' })
  createRole(@Body() dto: CreateRoleDto, @GetUser() user: AuthenticatedUser) {
    return this.rbacService.createRole(dto, user.id);
  }

  @Get('roles')
  @RequirePermissions('identity.role.read')
  @ApiOperation({ summary: 'List roles' })
  findRoles(@Query() query: RbacPaginationDto) {
    return this.rbacService.findRoles(query);
  }

  @Get('roles/:id')
  @RequirePermissions('identity.role.read')
  @ApiOperation({ summary: 'Get role by ID' })
  findRole(@Param('id', ParseUUIDPipe) id: string) {
    return this.rbacService.findRole(id);
  }

  @Put('roles/:id')
  @RequirePermissions('identity.role.update')
  @ApiOperation({ summary: 'Update role' })
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.rbacService.updateRole(id, dto, user.id);
  }

  @Delete('roles/:id')
  @RequirePermissions('identity.role.delete')
  @ApiOperation({ summary: 'Delete role' })
  deleteRole(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.rbacService.deleteRole(id, user.id);
  }

  @Get('permissions')
  @RequirePermissions('identity.role.read')
  @ApiOperation({ summary: 'List all permissions' })
  getPermissions() {
    return this.rbacService.getAllPermissions();
  }

  @Get('permissions/:module')
  @RequirePermissions('identity.role.read')
  @ApiOperation({ summary: 'List permissions by module' })
  getPermissionsByModule(@Param('module') module: string) {
    return this.rbacService.getPermissionsByModule(module);
  }

  @Post('roles/:id/permissions')
  @RequirePermissions('identity.role.update')
  @ApiOperation({ summary: 'Assign permissions to role' })
  assignPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignPermissionsDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.rbacService.assignPermissions(id, dto, user.id);
  }

  @Post('users/assign-role')
  @RequirePermissions('identity.user.update')
  @ApiOperation({ summary: 'Assign role to user' })
  assignRole(@Body() dto: AssignRoleDto, @GetUser() user: AuthenticatedUser) {
    return this.rbacService.assignRoleToUser(dto, user.id);
  }

  @Delete('users/:userId/roles/:roleId')
  @RequirePermissions('identity.user.update')
  @ApiOperation({ summary: 'Remove role from user' })
  removeRole(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
  ) {
    return this.rbacService.removeRoleFromUser(userId, roleId);
  }

  @Get('users/:userId/roles')
  @RequirePermissions('identity.user.read')
  @ApiOperation({ summary: 'Get user roles' })
  getUserRoles(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.rbacService.getUserRoles(userId);
  }
}
