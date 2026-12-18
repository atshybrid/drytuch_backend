import { Injectable, Scope, ServiceUnavailableException } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Inject } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DRYTUCH_TENANT_MOBILE } from '../storefront.constants';

@Injectable({ scope: Scope.REQUEST })
export class StorefrontTenantService {
  private cachedTenantId: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REQUEST) private readonly request: Request,
  ) {}

  /**
   * Resolve store tenant by:
   * 0. Authenticated TENANT user JWT (admin on platform host) — never trust wrong x-store-slug
   * 1. x-store-domain / Host → StoreSettings.customDomain (custom shop hosts)
   * 2. Host `{slug}.gumasta.amoghnya.in` → storeSlug
   * 3. x-store-slug header
   * 4. Fallback: DRYTUCH_TENANT_MOBILE env tenant
   */
  async getTenantId(): Promise<string> {
    if (this.cachedTenantId) return this.cachedTenantId;

    const authUser = (this.request as Request & { user?: { tenantId?: string; userType?: string } })
      .user;
    if (
      authUser?.tenantId &&
      String(authUser.userType || '').toUpperCase() === 'TENANT'
    ) {
      this.cachedTenantId = authUser.tenantId;
      return authUser.tenantId;
    }

    const slug = this.header('x-store-slug');
    const domainHeader = this.header('x-store-domain');
    const host = (domainHeader || this.request.headers.host || '')
      .toString()
      .split(':')[0]
      .toLowerCase();

    if (host && !this.isIpOrLocal(host) && !this.isPlatformHost(host)) {
      for (const domainHost of this.customDomainCandidates(host)) {
        const byDomain = await this.prisma.storeSettings.findFirst({
          where: { customDomain: domainHost },
          select: { tenantId: true },
        });
        if (byDomain) {
          this.cachedTenantId = byDomain.tenantId;
          return byDomain.tenantId;
        }
      }

      const productSlug =
        this.slugFromProductHost(host) ?? this.slugFromAmoghnyaHost(host);
      if (productSlug) {
        const byProduct = await this.prisma.storeSettings.findUnique({
          where: { storeSlug: productSlug },
          select: { tenantId: true },
        });
        if (byProduct) {
          this.cachedTenantId = byProduct.tenantId;
          return byProduct.tenantId;
        }
      }
    }

    if (slug) {
      const bySlug = await this.prisma.storeSettings.findUnique({
        where: { storeSlug: slug.toLowerCase() },
        select: { tenantId: true, isLive: true },
      });
      if (bySlug) {
        this.cachedTenantId = bySlug.tenantId;
        return bySlug.tenantId;
      }
    }

    const tenant = await this.prisma.tenant.findFirst({
      where: { mobile: DRYTUCH_TENANT_MOBILE, deletedAt: null },
      select: { id: true },
    });

    if (!tenant) {
      throw new ServiceUnavailableException(
        `Store tenant not found (${DRYTUCH_TENANT_MOBILE}). Run seeds or create StoreSettings.`,
      );
    }

    this.cachedTenantId = tenant.id;
    return tenant.id;
  }

  private header(name: string): string | undefined {
    const value = this.request.headers[name];
    if (Array.isArray(value)) return value[0]?.trim() || undefined;
    return value?.toString().trim() || undefined;
  }

  private isIpOrLocal(host: string): boolean {
    return (
      host === 'localhost' ||
      host.endsWith('.sslip.io') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host === '127.0.0.1'
    );
  }

  private isPlatformHost(host: string): boolean {
    return (
      host === 'gumasta.amoghnya.in' ||
      host === 'api.gumasta.amoghnya.in' ||
      host === 'www.gumasta.amoghnya.in'
    );
  }

  /** `{slug}.gumasta.amoghnya.in` → slug (excludes api/www). */
  private slugFromProductHost(host: string): string | null {
    const match = host.match(/^([a-z0-9-]+)\.gumasta\.amoghnya\.in$/);
    if (!match) return null;
    if (['api', 'www'].includes(match[1])) return null;
    return match[1];
  }

  /** `{slug}.amoghnya.in` demo hosts (nishcrafts.amoghnya.in, spa.amoghnya.in, …). */
  private slugFromAmoghnyaHost(host: string): string | null {
    const match = host.match(/^([a-z0-9-]+)\.amoghnya\.in$/);
    if (!match) return null;
    if (['api', 'www', 'gumasta'].includes(match[1])) return null;
    return match[1];
  }

  /** apex + www for custom domains stored without protocol (e.g. amragrofoods.com). */
  private customDomainCandidates(host: string): string[] {
    const out = [host];
    if (host.startsWith('www.')) out.push(host.slice(4));
    else out.push(`www.${host}`);
    return [...new Set(out)];
  }
}
