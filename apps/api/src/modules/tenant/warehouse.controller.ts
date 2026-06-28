import { Controller, Get, Post, Put, Body, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { WarehouseService } from './warehouse.service';
import { CreateWarehouseDto, PaginationQueryDto } from './dto/tenant.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';
import { ApiCommonErrors } from '../../common/decorators/swagger.decorator';

@ApiTags('Warehouses')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller('tenants/:tenantId/warehouses')
export class WarehouseController {
  constructor(private readonly warehouseService: WarehouseService) {}

  @Post()
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'Create warehouse',
    description: 'Requires businessUnitId and branchId. **Permission:** `tenant.update`',
  })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  create(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: CreateWarehouseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.create(tenantId, dto, user.id);
  }

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List warehouses for tenant' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiQuery({ name: 'branchId', required: false })
  findAll(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: PaginationQueryDto,
    @Query('branchId') branchId?: string,
  ) {
    return this.warehouseService.findAll(tenantId, query, branchId);
  }

  @Get(':id')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get warehouse' })
  findOne(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.warehouseService.findOne(tenantId, id);
  }

  @Put(':id')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Update warehouse' })
  update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateWarehouseDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.warehouseService.update(tenantId, id, dto, user.id);
  }
}
