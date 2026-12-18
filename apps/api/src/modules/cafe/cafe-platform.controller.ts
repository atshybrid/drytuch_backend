import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { ApiCommonErrors } from '../../common/decorators/swagger.decorator';
import { CafePlatformService } from './cafe-platform.service';

@ApiTags('Platform · Cafe')
@ApiCommonErrors()
@Controller('api/platform/cafes')
export class CafePlatformController {
  constructor(private readonly platform: CafePlatformService) {}

  @Post(':tenantId/provision')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Provision cafe settings for tenant' })
  provision(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: { slug?: string; cafeName?: string },
  ) {
    return this.platform.provision(tenantId, body);
  }
}
