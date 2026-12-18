import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingTradeDepotDeskService } from './manufacturing-trade-depot-desk.service';
import {
  ApproveMfgBranchStockRequestDto,
  ApproveMfgGatePassExitDto,
  ScanMfgGatePassDto,
} from './dto/manufacturing.dto';

const DEPOT_DESK_PERMS = [
  'manufacture.manage',
  'manufacture.warehouse.read',
  'manufacture.warehouse.transfer',
  'manufacture.warehouse.receive',
];

@ApiTags('Manufacturing trade depot desk')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing/trade-depot-desk')
export class ManufacturingTradeDepotDeskController {
  constructor(private readonly depotDesk: ManufacturingTradeDepotDeskService) {}

  @Get('dashboard-snapshot')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  @ApiOperation({ summary: 'Child company — accounts, stock, damages, ops, attendance (scoped)' })
  dashboardSnapshot(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.dashboardSnapshot(ctx.tenantId, user.id, {
      userId: user.id,
      permissions: user.permissions ?? [],
    });
  }

  @Get('stock-damages')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  stockDamages(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.listScopedStockDamages(ctx.tenantId, user.id);
  }

  @Get('me')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  @ApiOperation({ summary: 'Child company depot desk context' })
  me(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.depotDesk.getMyDeskContext(ctx.tenantId, user.id, {
      previewLegalEntityId: legalEntityId?.trim() || undefined,
      sessionLegalEntityId: user.legalEntityId,
      permissions: user.permissions,
      sessionDisplayName: user.fullName,
    });
  }

  @Get('stock')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  stock(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.listDepotStock(ctx.tenantId, user.id);
  }

  @Get('branches')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  branches(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.listRetailBranches(ctx.tenantId, user.id);
  }

  @Get('purchase-payables')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  purchasePayables(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.purchasePayablesSummary(ctx.tenantId, user.id);
  }

  @Get('branch-stock-overview')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  branchStockOverview(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.listBranchStockOverview(ctx.tenantId, user.id);
  }

  @Get('outlets/:retailBranchId/stock')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  outletStock(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('retailBranchId', ParseUUIDPipe) retailBranchId: string,
  ) {
    return this.depotDesk.getOutletStock(ctx.tenantId, user.id, retailBranchId);
  }

  @Get('transfers')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  transfers(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('status') status?: string,
  ) {
    return this.depotDesk.listDepotTransfers(ctx.tenantId, user.id, status);
  }

  @Get('inter-company/purchase-orders')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  interCompanyOrders(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.listInterCompanyOrders(ctx.tenantId, user.id);
  }

  @Get('inter-company/purchase-orders/:poId/receive-context')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  icPoReceiveContext(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('poId', ParseUUIDPipe) poId: string,
  ) {
    return this.depotDesk.getIcPoReceiveContext(ctx.tenantId, user.id, poId);
  }

  @Post('inter-company/purchase-orders/:poId/receive')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  receiveIcPoAtDepot(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('poId', ParseUUIDPipe) poId: string,
    @Body()
    body: {
      lines: Array<{
        variantId: string;
        receivedQty: number;
        damageQty?: number;
        damageNote?: string;
      }>;
      notes?: string;
    },
  ) {
    return this.depotDesk.receiveIcPoAtDepot(ctx.tenantId, user.id, poId, body);
  }

  @Post('factory-stock-hints')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  @ApiOperation({ summary: 'Plant factory on-hand (pcs) per catalog variant — SKU alias aware' })
  factoryStockHints(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() body: { variantIds?: string[] },
  ) {
    return this.depotDesk.factoryStockHints(ctx.tenantId, user.id, body.variantIds ?? []);
  }

  @Post('inter-company/purchase-orders')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  createInterCompanyPo(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body()
    body: {
      lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
      notes?: string;
    },
  ) {
    return this.depotDesk.createFactoryReplenishmentPo(ctx.tenantId, user.id, body);
  }

  @Get('gate-passes')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  @ApiOperation({ summary: 'Child company depot gate — factory delivery & outlet dispatch' })
  childGatePasses(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('status') status?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.depotDesk.listChildGatePasses(ctx.tenantId, user.id, status, {
      previewLegalEntityId: legalEntityId?.trim() || undefined,
      sessionLegalEntityId: user.legalEntityId,
      permissions: user.permissions,
    });
  }

  @Post('gate/scan')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  scanChildGate(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: ScanMfgGatePassDto,
  ) {
    return this.depotDesk.scanChildGatePass(ctx, dto, user.id);
  }

  @Post('gate-passes/:passId/approve')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  approveChildGate(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('passId', ParseUUIDPipe) passId: string,
    @Body() dto: ApproveMfgGatePassExitDto,
  ) {
    return this.depotDesk.approveChildGatePassById(ctx, passId, dto, user.id);
  }

  @Get('branch-stock-requests')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  branchStockRequests(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('status') status?: string,
  ) {
    return this.depotDesk.listBranchStockRequests(ctx.tenantId, user.id, status);
  }

  @Post('branch-stock-requests/:requestId/approve')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  approveBranchStockRequest(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: ApproveMfgBranchStockRequestDto,
  ) {
    return this.depotDesk.approveBranchStockRequest(ctx.tenantId, user.id, requestId, dto);
  }

  @Post('branch-stock-requests/:requestId/dispatch-from-depot')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  @ApiOperation({ summary: 'Child depot — direct dispatch to outlet (stock transfer + in transit)' })
  dispatchBranchRequestFromDepot(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.depotDesk.dispatchBranchRequestFromDepot(ctx.tenantId, user.id, requestId);
  }

  @Get('branch-stock-returns')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  branchStockReturns(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('status') status?: string,
  ) {
    return this.depotDesk.listBranchStockReturns(ctx.tenantId, user.id, status);
  }

  @Post('branch-stock-returns/:returnId/approve')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  approveBranchStockReturn(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('returnId', ParseUUIDPipe) returnId: string,
  ) {
    return this.depotDesk.approveBranchStockReturn(ctx.tenantId, user.id, returnId);
  }

  @Post('branch-stock-returns/:returnId/reject')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  rejectBranchStockReturn(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() body: { reason: string },
  ) {
    return this.depotDesk.rejectBranchStockReturn(ctx.tenantId, user.id, returnId, body.reason ?? '');
  }

  @Get('branch-sale-returns')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  branchSaleReturns(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('status') status?: string,
  ) {
    return this.depotDesk.listBranchSaleReturns(ctx.tenantId, user.id, status);
  }

  @Post('branch-sale-returns/:returnId/approve-refund')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  approveBranchSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() body: { refundMode: string; refundRef?: string; notes?: string },
  ) {
    return this.depotDesk.approveBranchSaleReturn(ctx.tenantId, user.id, returnId, body);
  }

  @Post('branch-sale-returns/:returnId/reject')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  rejectBranchSaleReturn(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('returnId', ParseUUIDPipe) returnId: string,
    @Body() body: { reason: string },
  ) {
    return this.depotDesk.rejectBranchSaleReturn(ctx.tenantId, user.id, returnId, body.reason ?? '');
  }

  @Post('branch-stock-requests/:requestId/reject')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  rejectBranchStockRequest(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() body: { reason: string },
  ) {
    return this.depotDesk.rejectBranchStockRequest(ctx.tenantId, user.id, requestId, body.reason ?? '');
  }

  @Get('expenses')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  companyExpenses(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: string,
  ) {
    return this.depotDesk.listCompanyExpenses(
      ctx.tenantId,
      user.id,
      { from, to, status },
      { userId: user.id, permissions: user.permissions ?? [] },
    );
  }

  @Get('ops-monitor')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  opsMonitor(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.depotDesk.opsMonitor(ctx.tenantId, user.id);
  }

  @Post('odometer-logs/:logId/review')
  @RequireAnyPermissions(...DEPOT_DESK_PERMS)
  reviewOdometer(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('logId', ParseUUIDPipe) logId: string,
    @Body()
    body: { action: 'approve' | 'reject'; reviewNote?: string; correctedOdometerKm?: number },
  ) {
    return this.depotDesk.reviewOdometerLog(ctx.tenantId, user.id, logId, body);
  }
}
