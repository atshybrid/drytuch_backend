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
import {
  CreateBrandDto,
  UpdateBrandDto,
  BrandQueryDto,
  LinkBrandIndustryDto,
} from './dto/brand.dto';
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
  @ApiOperation({
    summary: 'Create brand',
    description: 'Optional `industryId` links brand to an industry for voice + masters.',
  })
  create(@Body() dto: CreateBrandDto, @GetUser() user: AuthenticatedUser) {
    return this.brandService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('master.brand.read')
  @ApiOperation({
    summary: 'List brands',
    description: 'Pass `industryCode` to list only brands for that industry.',
  })
  findAll(@Query() query: BrandQueryDto) {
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

  @Post(':id/industries')
  @RequirePermissions('master.brand.update')
  @ApiOperation({ summary: 'Link brand to an industry' })
  linkIndustry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkBrandIndustryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.brandService.linkToIndustry(id, dto.industryId, user.id);
  }

  @Delete(':id/industries/:industryId')
  @RequirePermissions('master.brand.update')
  @ApiOperation({ summary: 'Unlink brand from an industry' })
  unlinkIndustry(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('industryId', ParseUUIDPipe) industryId: string,
  ) {
    return this.brandService.unlinkFromIndustry(id, industryId);
  }

  @Delete(':id')
  @RequirePermissions('master.brand.delete')
  @ApiOperation({ summary: 'Soft delete brand' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.brandService.remove(id, user.id);
  }
}
