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
import { SacService } from './sac.service';
import { CreateSacCodeDto, UpdateSacCodeDto } from './dto/sac.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('SAC')
@ApiBearerAuth()
@Controller('master/sac')
export class SacController {
  constructor(private readonly sacService: SacService) {}

  @Post()
  @RequirePermissions('master.sac.create')
  @ApiOperation({ summary: 'Create SAC code (service GST)' })
  create(@Body() dto: CreateSacCodeDto, @GetUser() user: AuthenticatedUser) {
    return this.sacService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('master.sac.read')
  @ApiOperation({ summary: 'List SAC codes' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.sacService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('master.sac.read')
  @ApiOperation({ summary: 'Get SAC code by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.sacService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('master.sac.update')
  @ApiOperation({ summary: 'Update SAC code' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSacCodeDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.sacService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('master.sac.delete')
  @ApiOperation({ summary: 'Soft delete SAC code' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.sacService.remove(id, user.id);
  }
}
