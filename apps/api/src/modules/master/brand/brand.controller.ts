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
import { BrandService } from './brand.service';
import { CreateBrandDto, UpdateBrandDto } from './dto/brand.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';

@ApiTags('Brands')
@ApiBearerAuth()
@Controller('master/brands')
export class BrandController {
  constructor(private readonly brandService: BrandService) {}

  @Post()
  @RequirePermissions('master.brand.create')
  @ApiOperation({ summary: 'Create brand' })
  create(@Body() dto: CreateBrandDto, @GetUser() user: AuthenticatedUser) {
    return this.brandService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('master.brand.read')
  @ApiOperation({ summary: 'List brands with pagination and search' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.brandService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('master.brand.read')
  @ApiOperation({ summary: 'Get brand by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.brandService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('master.brand.update')
  @ApiOperation({ summary: 'Update brand' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrandDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.brandService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('master.brand.delete')
  @ApiOperation({ summary: 'Soft delete brand' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.brandService.remove(id, user.id);
  }
}
