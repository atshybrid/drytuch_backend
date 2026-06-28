import { Controller, Get, Post, Put, Body, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BusinessUnitService } from './business-unit.service';
import { CreateBusinessUnitDto, PaginationQueryDto } from './dto/tenant.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Business Units')
@ApiBearerAuth()
@Controller('tenants/:tenantId/business-units')
export class BusinessUnitController {
  constructor(private readonly businessUnitService: BusinessUnitService) {}

  @Post()
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Create business unit' })
  create(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: CreateBusinessUnitDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.businessUnitService.create(tenantId, dto, user.id);
  }

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List business units' })
  findAll(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.businessUnitService.findAll(tenantId, query);
  }

  @Get(':id')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get business unit' })
  findOne(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.businessUnitService.findOne(tenantId, id);
  }

  @Put(':id')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Update business unit' })
  update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBusinessUnitDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.businessUnitService.update(tenantId, id, dto, user.id);
  }
}
