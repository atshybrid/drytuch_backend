import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireAnyPermissions, RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import type { TenantContext } from '@gumasta/types';
import {
  GenerateSupplyBillEwayDto,
  SandboxGenerateEwayBillDto,
  TestEwayBillAuthDto,
  UpdateEwayBillSettingsDto,
} from './dto/eway-bill.dto';
import { EwayBillService } from './eway-bill.service';

@ApiTags('E-way Bill')
@Controller('manufacturing/eway-bill')
export class EwayBillController {
  constructor(private readonly ewayBill: EwayBillService) {}

  @Get('status')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'E-way bill feature status (PeriOne / MasterGST)' })
  status(@GetTenantContext() ctx: TenantContext) {
    return this.ewayBill.getStatus(ctx.tenantId);
  }

  @Patch('settings')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Enable/disable e-way bill for tenant' })
  updateSettings(@GetTenantContext() ctx: TenantContext, @Body() dto: UpdateEwayBillSettingsDto) {
    return this.ewayBill.updateSettings(ctx.tenantId, dto);
  }

  @Post('test-auth')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Test PeriOne sandbox authentication for a GST state' })
  testAuth(@GetTenantContext() ctx: TenantContext, @Body() dto: TestEwayBillAuthDto) {
    return this.ewayBill.testAuth(ctx.tenantId, {
      gstStateCode: dto.gstStateCode,
      gstin: dto.gstin,
    });
  }

  @Post('stock-transfers/:id/generate')
  @RequirePermissions('manufacture.warehouse.transfer')
  @ApiOperation({ summary: 'Generate e-way bill for a stock transfer (≥ ₹50k)' })
  generateForTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ewayBill.generateForStockTransfer(ctx.tenantId, id);
  }

  @Post('supply-bills/:id/generate')
  @RequireAnyPermissions('manufacture.sales.create', 'manufacture.manage')
  @ApiOperation({ summary: 'Generate e-way bill for a supply bill / sale (≥ ₹50k)' })
  generateForSupplyBill(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GenerateSupplyBillEwayDto,
  ) {
    return this.ewayBill.generateForSupplyBill(ctx.tenantId, id, dto);
  }

  @Get('supply-bills/:id/print')
  @RequireAnyPermissions('manufacture.sales.read', 'manufacture.sales.create', 'manufacture.manage')
  @ApiOperation({ summary: 'Print HTML for supply bill e-way bill' })
  printSupplyBillEway(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ewayBill.getSupplyBillEwayPrint(ctx.tenantId, id);
  }

  @Get('sandbox/sample')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'Sample delivery challan + e-way payload for sandbox testing' })
  sandboxSample(
    @GetTenantContext() ctx: TenantContext,
    @Query('gstStateCode') gstStateCode?: string,
  ) {
    return this.ewayBill.getSandboxSample(ctx.tenantId, gstStateCode);
  }

  @Post('sandbox/generate')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Generate sandbox e-way bill from sample invoice/challan' })
  sandboxGenerate(@GetTenantContext() ctx: TenantContext, @Body() dto: SandboxGenerateEwayBillDto) {
    return this.ewayBill.generateSandboxTest(ctx.tenantId, dto);
  }

  @Get('sandbox/print')
  @RequirePermissions('manufacture.read')
  @ApiOperation({ summary: 'Print preview HTML for sandbox e-way bill' })
  sandboxPrint(
    @GetTenantContext() ctx: TenantContext,
    @Query('ewayBillNo') ewayBillNo?: string,
    @Query('gstStateCode') gstStateCode?: string,
    @Query('vehicleNo') vehicleNo?: string,
  ) {
    return this.ewayBill.getSandboxPrintPreview(ctx.tenantId, {
      ewayBillNo,
      gstStateCode,
      vehicleNo,
    });
  }
}
