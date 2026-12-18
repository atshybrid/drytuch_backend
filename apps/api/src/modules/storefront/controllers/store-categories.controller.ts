import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/auth.decorator';
import { StoreCategoriesService } from '../services/store-categories.service';

@ApiTags('Ecommerce Storefront')
@Public()
@Controller('api/categories')
export class StoreCategoriesController {
  constructor(private readonly categories: StoreCategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List storefront categories with product counts' })
  list() {
    return this.categories.list();
  }
}
