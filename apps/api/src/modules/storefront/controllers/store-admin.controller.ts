import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { StoreOrderStatus } from '@gumasta/database';
import { Public } from '../../../common/decorators/auth.decorator';
import { AuthService } from '../../auth/auth.service';
import {
  AdminCategoryDto,
  AdminLoginDto,
  AdminOrderStatusDto,
  AdminProductDto,
} from '../dto/storefront.dto';
import { StoreAdminService } from '../services/store-admin.service';
import { StoreCategoriesService } from '../services/store-categories.service';
import { StoreOrdersService } from '../services/store-orders.service';
import { StoreProductsService } from '../services/store-products.service';

@ApiTags('DryTuch Admin')
@Controller('api/admin')
export class StoreAdminController {
  constructor(
    private readonly auth: AuthService,
    private readonly products: StoreProductsService,
    private readonly categories: StoreCategoriesService,
    private readonly orders: StoreOrdersService,
    private readonly admin: StoreAdminService,
  ) {}

  @Public()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Drytuch admin login (mobile + MPIN)' })
  async login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    const result = await this.auth.loginWithMobile(
      dto,
      req.ip,
      req.headers['user-agent'],
    );
    return {
      token: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      user: result.user,
    };
  }

  @Get('products')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'All products including inactive' })
  listProducts() {
    return this.products.listAllAdmin(true);
  }

  @Post('products')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add storefront product' })
  createProduct(@Body() dto: AdminProductDto) {
    return this.admin.createProduct(dto);
  }

  @Put('products/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update storefront product' })
  updateProduct(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminProductDto) {
    return this.admin.updateProduct(id, dto);
  }

  @Delete('products/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Deactivate storefront product' })
  deleteProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deactivateProduct(id);
  }

  @Get('categories')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'All categories' })
  listCategories() {
    return this.categories.listAllAdmin();
  }

  @Post('categories')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add category' })
  createCategory(@Body() dto: AdminCategoryDto) {
    return this.admin.createCategory(dto);
  }

  @Put('categories/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update category' })
  updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminCategoryDto) {
    return this.admin.updateCategory(id, dto);
  }

  @Get('orders')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List customer orders' })
  listOrders(@Query('status') status?: StoreOrderStatus) {
    return this.orders.listAdmin(status);
  }

  @Patch('orders/:id/status')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update order status (SHIPPED, DELIVERED, etc.)' })
  updateOrderStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminOrderStatusDto,
  ) {
    return this.orders.updateStatus(id, dto.status);
  }
}
