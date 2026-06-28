import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TenantService } from './tenant.service';
import { CreateTenantDto, UpdateTenantDto, PaginationQueryDto } from './dto/tenant.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Tenants')
@ApiBearerAuth()
@Controller('tenants')
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  @Post()
  @RequirePermissions('tenant.create')
  @ApiOperation({ summary: 'Create a new tenant' })
  create(@Body() dto: CreateTenantDto, @GetUser() user: AuthenticatedUser) {
    return this.tenantService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List all tenants' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.tenantService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get tenant by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenantService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Update tenant' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('tenant.delete')
  @ApiOperation({ summary: 'Soft delete tenant' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.tenantService.remove(id, user.id);
  }
}
