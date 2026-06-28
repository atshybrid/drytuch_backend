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
import { HsnService } from './hsn.service';
import { CreateHsnCodeDto, UpdateHsnCodeDto } from './dto/hsn.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('HSN')
@ApiBearerAuth()
@Controller('master/hsn')
export class HsnController {
  constructor(private readonly hsnService: HsnService) {}

  @Post()
  @RequirePermissions('master.hsn.create')
  @ApiOperation({ summary: 'Create HSN code' })
  create(@Body() dto: CreateHsnCodeDto, @GetUser() user: AuthenticatedUser) {
    return this.hsnService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('master.hsn.read')
  @ApiOperation({ summary: 'List HSN codes' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.hsnService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('master.hsn.read')
  @ApiOperation({ summary: 'Get HSN code by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.hsnService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('master.hsn.update')
  @ApiOperation({ summary: 'Update HSN code' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHsnCodeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.hsnService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('master.hsn.delete')
  @ApiOperation({ summary: 'Soft delete HSN code' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.hsnService.remove(id, user.id);
  }
}
