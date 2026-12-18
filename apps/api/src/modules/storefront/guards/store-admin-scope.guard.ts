import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedUser } from '@gumasta/types';
import { IS_PUBLIC_KEY } from '../../../common/decorators/auth.decorator';

/**
 * Store admin API scopes by permission / role code.
 * Full owner: tenant.update or catalog write.
 * STORE_OPERATIONS: orders, COD, Delhivery (no settings/products/refunds/team write).
 * FULFILLMENT: pack queue + status to PROCESSING only (no PII routes stripped in list service).
 * ACCOUNTANT: GSTR-1 only.
 */
@Injectable()
export class StoreAdminScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthenticatedUser | undefined;
    if (!user) return true;

    const perms = user.permissions ?? [];
    const roleCodes = user.roles?.map((r) => r.code) ?? [];

    const isFullAdmin =
      roleCodes.includes('TENANT_ADMIN') ||
      perms.includes('tenant.update') ||
      perms.includes('catalog.tenant-product.update') ||
      perms.includes('accounting.ca.manage');
    if (isFullAdmin) return true;

    const url = String(req.url || req.originalUrl || '');

    const isStoreOps =
      roleCodes.includes('STORE_OPERATIONS') || perms.includes('store.orders.manage');
    const isFulfillment =
      roleCodes.includes('FULFILLMENT') || perms.includes('store.fulfill.pack');

    const orderRoutes =
      url.includes('/orders') ||
      url.includes('/delhivery') ||
      url.includes('/dashboard');
    const catalogWrite =
      url.includes('/products') ||
      url.includes('/categories') ||
      url.includes('/coupons') ||
      url.includes('/banners') ||
      url.includes('/suppliers') ||
      url.includes('/settings') ||
      url.includes('/team') ||
      url.includes('/uploads');
    const refundRoute = url.includes('/refund');

    if (isStoreOps) {
      if (catalogWrite || refundRoute) {
        throw new ForbiddenException('Order manager cannot change catalog, settings, or refunds.');
      }
      if (orderRoutes || url.includes('/push/')) return true;
      throw new ForbiddenException('Order manager access is limited to orders and shipping.');
    }

    if (isFulfillment) {
      if (catalogWrite || refundRoute || url.includes('/collect-cod') || url.includes('/accounting')) {
        throw new ForbiddenException('Packer access is limited to the pack queue.');
      }
      if (url.includes('/orders') || url.includes('/dashboard')) return true;
      throw new ForbiddenException('Packer access is limited to orders.');
    }

    const isGstRoute =
      url.includes('/accounting/gstr1') || url.includes('/accounting/gst');
    if (perms.includes('accounting.gstr1.read') && isGstRoute) {
      return true;
    }

    throw new ForbiddenException(
      'CA login can only access GST / GSTR-1 reports. Ask the store admin for full access.',
    );
  }
}
