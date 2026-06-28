import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { ProductListQueryDto } from '../dto/storefront.dto';
import { StoreProductsService } from '../services/store-products.service';
import { StoreCategoriesService } from '../services/store-categories.service';

/**
 * Same storefront handlers under /api/v1/store/* for clients that use API_PREFIX as base URL.
 * Public D2C routes also remain at /api/products (no /v1).
 */
@ApiTags('DryTuch Store (v1)')
@Public()
@Controller('store/products')
export class StoreV1ProductsController {
  constructor(private readonly products: StoreProductsService) {}

  @Get()
  @ApiOperation({ summary: 'List storefront products (via /api/v1/store/products)' })
  list(@Query() query: ProductListQueryDto) {
    return this.products.list(query);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Product detail by slug (via /api/v1/store/products/:slug)' })
  getBySlug(@Param('slug') slug: string) {
    return this.products.getBySlug(slug);
  }
}

@ApiTags('DryTuch Store (v1)')
@Public()
@Controller('store/categories')
export class StoreV1CategoriesController {
  constructor(private readonly categories: StoreCategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List storefront categories (via /api/v1/store/categories)' })
  list() {
    return this.categories.list();
  }
}
