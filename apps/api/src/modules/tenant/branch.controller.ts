import { Controller, Get, Post, Put, Body, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BranchService } from './branch.service';
import { CreateBranchDto, PaginationQueryDto } from './dto/tenant.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Branches')
@ApiBearerAuth()
@Controller('tenants/:tenantId/branches')
export class BranchController {
  constructor(private readonly branchService: BranchService) {}

  @Post()
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Create branch' })
  create(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: CreateBranchDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchService.create(tenantId, dto, user.id);
  }

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List branches' })
  @ApiQuery({ name: 'businessUnitId', required: false })
  findAll(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: PaginationQueryDto,
    @Query('businessUnitId') businessUnitId?: string,
  ) {
    return this.branchService.findAll(tenantId, query, businessUnitId);
  }

  @Get(':id')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get branch' })
  findOne(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.branchService.findOne(tenantId, id);
  }

  @Put(':id')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Update branch' })
  update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBranchDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.branchService.update(tenantId, id, dto, user.id);
  }
}
