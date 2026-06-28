import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TerritoryService } from './territory.service';
import {
  CreateStateDto,
  CreateDistrictDto,
  CreateMandalDto,
  TerritoryQueryDto,
} from './dto/territory.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';

@ApiTags('Territories')
@ApiBearerAuth()
@Controller('territories')
export class TerritoryController {
  constructor(private readonly territoryService: TerritoryService) {}

  @Post('states')
  @RequirePermissions('partner.create')
  @ApiOperation({ summary: 'Create state' })
  createState(@Body() dto: CreateStateDto) {
    return this.territoryService.createState(dto);
  }

  @Get('states')
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'List states' })
  findStates(@Query() query: TerritoryQueryDto) {
    return this.territoryService.findStates(query);
  }

  @Post('districts')
  @RequirePermissions('partner.create')
  @ApiOperation({ summary: 'Create district' })
  createDistrict(@Body() dto: CreateDistrictDto) {
    return this.territoryService.createDistrict(dto);
  }

  @Get('districts')
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'List districts' })
  findDistricts(@Query() query: TerritoryQueryDto) {
    return this.territoryService.findDistricts(query);
  }

  @Post('mandals')
  @RequirePermissions('partner.create')
  @ApiOperation({ summary: 'Create mandal' })
  createMandal(@Body() dto: CreateMandalDto) {
    return this.territoryService.createMandal(dto);
  }

  @Get('mandals')
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'List mandals' })
  findMandals(@Query() query: TerritoryQueryDto) {
    return this.territoryService.findMandals(query);
  }
}
