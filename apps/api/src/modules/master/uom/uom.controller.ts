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
import { UomService } from './uom.service';
import { CreateUomDto, UpdateUomDto, CreateUomConversionDto } from './dto/uom.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('UOM')
@ApiBearerAuth()
@Controller('master/uom')
export class UomController {
  constructor(private readonly uomService: UomService) {}

  @Post()
  @RequirePermissions('master.uom.create')
  @ApiOperation({ summary: 'Create unit of measure' })
  create(@Body() dto: CreateUomDto, @GetUser() user: AuthenticatedUser) {
    return this.uomService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('master.uom.read')
  @ApiOperation({ summary: 'List UOMs' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.uomService.findAll(query);
  }

  @Get('conversions')
  @RequirePermissions('master.uom.read')
  @ApiOperation({ summary: 'List all UOM conversions' })
  findAllConversions() {
    return this.uomService.findConversions();
  }

  @Post('conversions')
  @RequirePermissions('master.uom.create')
  @ApiOperation({ summary: 'Create UOM conversion (e.g. 1 KG = 1000 GM)' })
  createConversion(@Body() dto: CreateUomConversionDto, @GetUser() user: AuthenticatedUser) {
    return this.uomService.createConversion(dto, user.id);
  }

  @Get(':id')
  @RequirePermissions('master.uom.read')
  @ApiOperation({ summary: 'Get UOM by ID with conversions' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.uomService.findOne(id);
  }

  @Get(':id/conversions')
  @RequirePermissions('master.uom.read')
  @ApiOperation({ summary: 'Get conversions for a UOM' })
  findConversions(@Param('id', ParseUUIDPipe) id: string) {
    return this.uomService.findConversions(id);
  }

  @Put(':id')
  @RequirePermissions('master.uom.update')
  @ApiOperation({ summary: 'Update UOM' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUomDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.uomService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('master.uom.delete')
  @ApiOperation({ summary: 'Soft delete UOM' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.uomService.remove(id, user.id);
  }
}
