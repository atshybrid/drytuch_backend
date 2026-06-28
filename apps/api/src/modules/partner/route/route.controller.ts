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
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { RouteService } from './route.service';
import { CreateRouteDto, UpdateRouteDto, RouteQueryDto } from './dto/route.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { GetTenantContext } from '../../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../../common/decorators/swagger.decorator';

@ApiTags('Routes')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('routes')
export class RouteController {
  constructor(private readonly routeService: RouteService) {}

  @Post()
  @RequirePermissions('partner.route-assign')
  @ApiOperation({
    summary: 'Create sales route',
    description:
      'Link route to state/district/mandal. Get territory IDs from `/territories/*`. **Permission:** `partner.route-assign`',
  })
  @ApiOkResponse({ description: 'Route with state, district, mandal' })
  create(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateRouteDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.routeService.create(ctx, dto, user.id);
  }

  @Get()
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'List routes for tenant' })
  findAll(@GetTenantContext() ctx: TenantContext, @Query() query: RouteQueryDto) {
    return this.routeService.findAll(ctx, query);
  }

  @Get(':id')
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'Get route by ID' })
  findOne(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.routeService.findOne(ctx, id);
  }

  @Put(':id')
  @RequirePermissions('partner.route-assign')
  @ApiOperation({ summary: 'Update route' })
  update(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRouteDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.routeService.update(ctx, id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('partner.route-assign')
  @ApiOperation({ summary: 'Soft delete route' })
  remove(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.routeService.remove(ctx, id, user.id);
  }
}
