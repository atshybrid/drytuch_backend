import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorator';
import { HostRoutingService } from './host-routing.service';

@ApiTags('Host Routing')
@Controller('host-routing')
export class HostRoutingController {
  constructor(private readonly hostRouting: HostRoutingService) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'White-label host routing map for the web edge middleware' })
  config() {
    return this.hostRouting.getConfig();
  }
}
