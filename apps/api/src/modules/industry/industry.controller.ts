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
import { IndustryService } from './industry.service';
import {
  CreateIndustryDto,
  UpdateIndustryDto,
  CreateIndustryFieldDto,
  UpsertIndustryModuleDto,
  IndustryPaginationDto,
} from './dto/industry.dto';
import { RequirePermissions, Public } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Industries')
@Controller('industries')
export class IndustryController {
  constructor(private readonly industryService: IndustryService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all industries' })
  findAll(@Query() query: IndustryPaginationDto) {
    return this.industryService.findAll(query);
  }

  @Public()
  @Get('code/:code')
  @ApiOperation({ summary: 'Get industry by code' })
  findByCode(@Param('code') code: string) {
    return this.industryService.findByCode(code);
  }

  @Get(':id')
  @ApiBearerAuth()
  @RequirePermissions('industry.read')
  @ApiOperation({ summary: 'Get industry by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.industryService.findOne(id);
  }

  @Post()
  @ApiBearerAuth()
  @RequirePermissions('industry.create')
  @ApiOperation({ summary: 'Create industry' })
  create(@Body() dto: CreateIndustryDto, @GetUser() user: AuthenticatedUser) {
    return this.industryService.create(dto, user.id);
  }

  @Put(':id')
  @ApiBearerAuth()
  @RequirePermissions('industry.update')
  @ApiOperation({ summary: 'Update industry' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIndustryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.industryService.update(id, dto, user.id);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @RequirePermissions('industry.delete')
  @ApiOperation({ summary: 'Delete industry' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.industryService.remove(id, user.id);
  }

  @Post(':id/fields')
  @ApiBearerAuth()
  @RequirePermissions('industry.update')
  @ApiOperation({ summary: 'Add industry field' })
  addField(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateIndustryFieldDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.industryService.addField(id, dto, user.id);
  }

  @Put('fields/:fieldId')
  @ApiBearerAuth()
  @RequirePermissions('industry.update')
  @ApiOperation({ summary: 'Update industry field' })
  updateField(
    @Param('fieldId', ParseUUIDPipe) fieldId: string,
    @Body() dto: CreateIndustryFieldDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.industryService.updateField(fieldId, dto, user.id);
  }

  @Delete('fields/:fieldId')
  @ApiBearerAuth()
  @RequirePermissions('industry.update')
  @ApiOperation({ summary: 'Delete industry field' })
  removeField(
    @Param('fieldId', ParseUUIDPipe) fieldId: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.industryService.removeField(fieldId, user.id);
  }

  @Post(':id/modules')
  @ApiBearerAuth()
  @RequirePermissions('industry.update')
  @ApiOperation({ summary: 'Configure industry module' })
  upsertModule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertIndustryModuleDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.industryService.upsertModule(id, dto, user.id);
  }
}
