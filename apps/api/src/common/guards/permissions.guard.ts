import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANY_PERMISSIONS_KEY, IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const anyPermissions = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (anyPermissions?.length) {
      const request = context.switchToHttp().getRequest();
      const user = request.user as AuthenticatedUser;
      if (!user) throw new ForbiddenException('User not authenticated');
      const ok = anyPermissions.some((perm) => this.userHasPermission(user.permissions, perm));
      if (!ok) {
        throw new ForbiddenException(
          `Missing one of required permissions: ${anyPermissions.join(', ')}`,
        );
      }
      return true;
    }

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermissions || requiredPermissions.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    const hasPermission = requiredPermissions.every((perm) =>
      this.userHasPermission(user.permissions, perm),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        `Missing required permissions: ${requiredPermissions.join(', ')}`,
      );
    }

    return true;
  }

  private userHasPermission(permissions: string[], required: string): boolean {
    if (permissions.includes('*')) return true;
    if (permissions.includes(required)) return true;
    if (permissions.includes('cafe.manage') && required.startsWith('cafe.')) {
      return true;
    }
    if (permissions.includes('manufacture.manage') && required.startsWith('manufacture.gate.')) {
      return true;
    }
    return false;
  }
}
