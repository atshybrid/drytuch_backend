import { Controller, Get, Post, Body, Query, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiParam,
} from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import {
  CreateOpeningStockDto,
  StockQueryDto,
  StockRegisterQueryDto,
  StockLedgerQueryDto,
} from '../catalog/tenant-product/dto/tenant-product.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';

@ApiTags('Inventory')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('opening-stock')
  @RequirePermissions('inventory.opening-stock.create')
  @ApiOperation({
    summary: 'Post opening stock',
    description: `Stock stored in **base UOM** (PCS/KG). Use \`quantityUom: CARTON\` to enter cartons — e.g. 5 cartons × 100 units = 500 base units.

**Permission:** \`inventory.opening-stock.create\``,
  })
  @ApiCreatedResponse({
    description: 'Lines with quantityInBase and running balance per variant',
  })
  createOpeningStock(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateOpeningStockDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.inventoryService.createOpeningStock(ctx, dto, user.id);
  }

  @Get('stock/register')
  @RequirePermissions('inventory.stock.read')
  @ApiOperation({
    summary: 'Stock register — variant-wise totals',
    description:
      'One row per item variation with **totalQuantityOnHand** across warehouses + per-warehouse breakdown. Use for Stock Register screen.',
  })
  @ApiOkResponse({ description: 'Paginated variant-wise stock register' })
  getStockRegister(@GetTenantContext() ctx: TenantContext, @Query() query: StockRegisterQueryDto) {
    return this.inventoryService.getStockRegister(ctx, query);
  }

  @Get('stock/register/:variantId')
  @RequirePermissions('inventory.stock.read')
  @ApiOperation({
    summary: 'Single variant stock register',
    description: 'All warehouses stock for one variation (pack size).',
  })
  @ApiParam({ name: 'variantId', format: 'uuid' })
  getVariantStockRegister(
    @GetTenantContext() ctx: TenantContext,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Query() query: StockRegisterQueryDto,
  ) {
    return this.inventoryService.getVariantStockRegister(ctx, variantId, query);
  }

  @Get('stock/summary')
  @RequirePermissions('inventory.stock.read')
  @ApiOperation({
    summary: 'Branch-wise stock summary',
    description: 'Aggregated stock per branch with warehouse breakdown. Use for dashboard cards.',
  })
  @ApiOkResponse({ description: 'Array of branches with totalQuantity and warehouse list' })
  getStockSummary(@GetTenantContext() ctx: TenantContext) {
    return this.inventoryService.getStockSummary(ctx);
  }

  @Get('stock')
  @RequirePermissions('inventory.stock.read')
  @ApiOperation({
    summary: 'Warehouse-wise stock list',
    description:
      'One row per warehouse + variant. Includes warehouse/branch names, MRP, cartonQuantity. Filter: warehouseId, branchId, tenantProductId, search.',
  })
  @ApiOkResponse({ description: 'Paginated stock balances by warehouse + variant' })
  getStock(@GetTenantContext() ctx: TenantContext, @Query() query: StockQueryDto) {
    return this.inventoryService.getStock(ctx, query);
  }

  @Get('stock-ledger')
  @RequirePermissions('inventory.stock.read')
  @ApiOperation({
    summary: 'Stock movement register (ledger)',
    description: 'All IN/OUT movements: OPENING, PURCHASE, SALE, etc. Includes warehouse name.',
  })
  @ApiOkResponse({ description: 'Paginated ledger entries' })
  getStockLedger(@GetTenantContext() ctx: TenantContext, @Query() query: StockLedgerQueryDto) {
    return this.inventoryService.getStockLedger(ctx, query);
  }
}
