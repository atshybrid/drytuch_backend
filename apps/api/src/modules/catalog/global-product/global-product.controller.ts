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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse } from '@nestjs/swagger';
import { GlobalProductService } from './global-product.service';
import {
  CreateGlobalProductDto,
  UpdateGlobalProductDto,
  GlobalProductSearchDto,
  RejectGlobalProductDto,
  AddAliasDto,
  GlobalProductVariantDto,
  GlobalProductImageDto,
  GlobalProductListDto,
} from './dto/global-product.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { AuthenticatedUser } from '@gumasta/types';
import { ApiCommonErrors } from '../../../common/decorators/swagger.decorator';

@ApiTags('Global Product Catalog')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller('catalog/global-products')
export class GlobalProductController {
  constructor(private readonly globalProductService: GlobalProductService) {}

  @Get('search')
  @RequirePermissions('catalog.global-product.search')
  @ApiOperation({
    summary: 'Search global products',
    description:
      'Search by name, alias (Telugu), SKU, barcode, brand. Filter by `industryCode` (DISTRIBUTOR, TRADER, AGRICULTURAL_INPUTS, HARDWARE_SANITARY, ECOMMERCE). **Permission:** `catalog.global-product.search`',
  })
  @ApiOkResponse({ description: 'Array of products with variants, industry, brand, category' })
  search(@Query() dto: GlobalProductSearchDto) {
    return this.globalProductService.search(dto);
  }

  @Get('pending')
  @RequirePermissions('catalog.global-product.approve')
  @ApiOperation({ summary: 'List products pending approval' })
  findPending(@Query() query: PaginationQueryDto) {
    return this.globalProductService.findPending(query);
  }

  @Post()
  @RequirePermissions('catalog.global-product.create')
  @ApiOperation({ summary: 'Create global product (Super Admin)' })
  create(@Body() dto: CreateGlobalProductDto, @GetUser() user: AuthenticatedUser) {
    return this.globalProductService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('catalog.global-product.read')
  @ApiOperation({
    summary: 'List global products',
    description: 'Optional `industryCode` for industry-wise voice / master catalog.',
  })
  findAll(@Query() query: GlobalProductListDto) {
    return this.globalProductService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('catalog.global-product.read')
  @ApiOperation({ summary: 'Get global product by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.globalProductService.findOne(id);
  }

  @Put(':id')
  @RequirePermissions('catalog.global-product.update')
  @ApiOperation({ summary: 'Update global product' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGlobalProductDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.globalProductService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('catalog.global-product.delete')
  @ApiOperation({ summary: 'Soft delete global product' })
  remove(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.globalProductService.remove(id, user.id);
  }

  @Post(':id/approve')
  @RequirePermissions('catalog.global-product.approve')
  @ApiOperation({ summary: 'Approve pending global product' })
  approve(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: AuthenticatedUser) {
    return this.globalProductService.approve(id, user.id);
  }

  @Post(':id/reject')
  @RequirePermissions('catalog.global-product.approve')
  @ApiOperation({ summary: 'Reject pending global product' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectGlobalProductDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.globalProductService.reject(id, dto.reason, user.id);
  }

  @Post(':id/aliases')
  @RequirePermissions('catalog.global-product.update')
  @ApiOperation({ summary: 'Add product alias for AI search' })
  addAlias(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddAliasDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.globalProductService.addAlias(id, dto, user.id);
  }

  @Post(':id/variants')
  @RequirePermissions('catalog.global-product.update')
  @ApiOperation({
    summary: 'Add product variant',
    description: 'Supports barcode, cartonBarcode, cartonUomId, unitsPerCarton.',
  })
  addVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GlobalProductVariantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.globalProductService.addVariant(id, dto, user.id);
  }

  @Post(':id/images')
  @RequirePermissions('catalog.global-product.update')
  @ApiOperation({ summary: 'Add product image' })
  addImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GlobalProductImageDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.globalProductService.addImage(id, dto, user.id);
  }
}
