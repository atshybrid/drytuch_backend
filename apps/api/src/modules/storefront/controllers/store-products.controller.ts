import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { ProductListQueryDto } from '../dto/storefront.dto';
import { StoreProductsService } from '../services/store-products.service';
import { StoreReviewsService } from '../services/store-reviews.service';

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api/products')
export class StoreProductsController {
  constructor(
    private readonly products: StoreProductsService,
    private readonly reviewsSvc: StoreReviewsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List storefront products (public)' })
  list(@Query() query: ProductListQueryDto) {
    return this.products.list(query);
  }

  @Get(':slug/reviews')
  @ApiOperation({ summary: 'Published reviews for a product' })
  reviews(@Param('slug') slug: string) {
    return this.reviewsSvc.listByProductSlug(slug);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Product detail by slug + related products' })
  getBySlug(@Param('slug') slug: string) {
    return this.products.getBySlug(slug);
  }
}
