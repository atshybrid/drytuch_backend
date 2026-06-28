import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorator';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Full health check (PostgreSQL, Redis, MinIO)' })
  check() {
    return this.healthService.checkAll();
  }

  @Public()
  @Get('live')
  @ApiOperation({ summary: 'Liveness probe — API process is running' })
  live() {
    return this.healthService.checkLive();
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe — all dependencies available' })
  ready() {
    return this.healthService.checkReady();
  }
}
