import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface HostRoutingConfig {
  /** host → canonical host (301) */
  redirects: Record<string, string>;
  /** host → path to send "/" to */
  homePaths: Record<string, string>;
  /** hosts that serve only the manufacturing ERP */
  mfgHosts: string[];
}

const CACHE_TTL_MS = 60_000;

function normalizeHost(value: string | null | undefined): string | null {
  const h = (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  return h || null;
}

@Injectable()
export class HostRoutingService {
  private readonly logger = new Logger(HostRoutingService.name);
  private cache: { at: number; value: HostRoutingConfig } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getConfig(): Promise<HostRoutingConfig> {
    if (this.cache && Date.now() - this.cache.at < CACHE_TTL_MS) return this.cache.value;

    const config: HostRoutingConfig = { redirects: {}, homePaths: {}, mfgHosts: [] };
    const mfg = new Set<string>();

    try {
      const routes = await this.prisma.hostRoute.findMany({ where: { isActive: true } });
      for (const r of routes) {
        const host = normalizeHost(r.host);
        if (!host) continue;
        if (r.kind === 'REDIRECT') {
          const target = normalizeHost(r.target);
          if (target && target !== host) config.redirects[host] = target;
        } else if (r.kind === 'HOME_PATH' && r.target?.startsWith('/')) {
          config.homePaths[host] = r.target;
        } else if (r.kind === 'MFG_ONLY') {
          mfg.add(host);
        }
      }
    } catch (err) {
      // Table missing (manual_host_routes.sql not applied yet) — fall through with what we have.
      this.logger.warn(`host_routes unavailable: ${(err as Error).message}`);
    }

    // White-label manufacturing ERP domains configured by tenants themselves.
    const mfgSettings = await this.prisma.manufactureSettings.findMany({
      where: { customDomain: { not: null } },
      select: { customDomain: true },
    });
    for (const s of mfgSettings) {
      const host = normalizeHost(s.customDomain);
      if (host) mfg.add(host);
    }

    config.mfgHosts = [...mfg];
    this.cache = { at: Date.now(), value: config };
    return config;
  }
}
