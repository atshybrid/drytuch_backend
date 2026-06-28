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
import { GstService } from './gst.service';
import { CreateGstRateDto, UpdateGstRateDto } from './dto/gst.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('GST')
@ApiBearerAuth()
@Controller('master/gst')
export class GstController {
  constructor(private readonly gstService: GstService) {}

  @Post()
  @RequirePermissions('master.gst.create')
  @ApiOperation({ summary: 'Create GST rate' })
  create(@Body() dto: CreateGstRateDto, @GetUser() user: AuthenticatedUser) {
    return this.gstService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('master.gst.read')
  @ApiOperation({ summary: 'List GST rates' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.gstService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('master.gst.read')
  @ApiOperation({ summary: 'Get GST rate by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.gstService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('master.gst.update')
  @ApiOperation({ summary: 'Update GST rate' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGstRateDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.gstService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('master.gst.delete')
  @ApiOperation({ summary: 'Soft delete GST rate' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.gstService.remove(id, user.id);
  }
}
