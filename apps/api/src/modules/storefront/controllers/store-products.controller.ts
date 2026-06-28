import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { ProductListQueryDto } from '../dto/storefront.dto';
import { StoreProductsService } from '../services/store-products.service';

@ApiTags('DryTuch Store')
@Public()
@Controller('api/products')
export class StoreProductsController {
  constructor(private readonly products: StoreProductsService) {}

  @Get()
  @ApiOperation({ summary: 'List storefront products (public)' })
  list(@Query() query: ProductListQueryDto) {
    return this.products.list(query);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Product detail by slug + related products' })
  getBySlug(@Param('slug') slug: string) {
    return this.products.getBySlug(slug);
  }
}
