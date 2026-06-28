import {
  createParamDecorator,
  ExecutionContext,
  BadRequestException,
} from '@nestjs/common';
import { TenantContext } from '@gumasta/types';
import { AuthenticatedUser } from '@gumasta/types';

export const GetTenantContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;
    const headerCtx = request.tenantContext as TenantContext | undefined;

    const tenantId = user?.tenantId ?? headerCtx?.tenantId;
    if (!tenantId) {
      throw new BadRequestException(
        'Tenant context required. Set x-tenant-id header or use a tenant user.',
      );
    }

    return {
      tenantId,
      businessUnitId: headerCtx?.businessUnitId ?? user?.businessUnitId,
      branchId: headerCtx?.branchId ?? user?.branchId,
    };
  },
);
