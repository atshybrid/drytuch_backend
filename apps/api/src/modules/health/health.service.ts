import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import Redis from 'ioredis';

export interface ServiceHealth {
  status: 'ok' | 'error' | 'skipped';
  latencyMs?: number;
  message?: string;
}

export interface HealthReport {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  services: Record<string, ServiceHealth>;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async checkAll(): Promise<HealthReport> {
    const [database, redis, minio] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkMinio(),
    ]);

    const services = { database, redis, minio, api: { status: 'ok' as const } };
    const errors = Object.values(services).filter((s) => s.status === 'error').length;

    return {
      status: errors === 0 ? 'healthy' : errors === Object.keys(services).length - 1 ? 'unhealthy' : 'degraded',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      services,
    };
  }

  async checkLive(): Promise<{ status: string }> {
    return { status: 'ok' };
  }

  async checkReady(): Promise<HealthReport> {
    return this.checkAll();
  }

  private async checkDatabase(): Promise<ServiceHealth> {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', latencyMs: Date.now() - start };
    } catch (err) {
      this.logger.warn(`Database health check failed: ${err}`);
      return { status: 'error', message: 'PostgreSQL unreachable' };
    }
  }

  private async checkRedis(): Promise<ServiceHealth> {
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    const password = this.config.get<string>('REDIS_PASSWORD');

    const start = Date.now();
    const client = new Redis({
      host,
      port,
      password: password || undefined,
      connectTimeout: 3000,
      maxRetriesPerRequest: 1,
    });

    try {
      const pong = await client.ping();
      client.disconnect();
      if (pong !== 'PONG') {
        return { status: 'error', message: 'Unexpected Redis response' };
      }
      return { status: 'ok', latencyMs: Date.now() - start };
    } catch (err) {
      client.disconnect();
      this.logger.warn(`Redis health check failed: ${err}`);
      return { status: 'error', message: 'Redis unreachable' };
    }
  }

  private async checkMinio(): Promise<ServiceHealth> {
    const endpoint = this.config.get<string>(
      'AWS_S3_ENDPOINT',
      'http://localhost:9000',
    );
    const healthUrl = `${endpoint.replace(/\/$/, '')}/minio/health/live`;

    const start = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(healthUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok) {
        return { status: 'error', message: `MinIO returned ${response.status}` };
      }
      return { status: 'ok', latencyMs: Date.now() - start };
    } catch (err) {
      this.logger.warn(`MinIO health check failed: ${err}`);
      return { status: 'error', message: 'MinIO unreachable' };
    }
  }
}
