import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ManufacturingSalesService } from './manufacturing-sales.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingFieldDeskService } from './manufacturing-field-desk.service';
import { ManufacturingFieldRouteService } from './manufacturing-field-route.service';
import {
  AssignFieldRouteDto,
  CreateFieldRouteDto,
  UpdateFieldRouteDto,
} from './dto/manufacturing-field-route.dto';
import {
  AssignFleetVehicleDto,
  RejectFieldCashHandoverDto,
  SubmitFieldCashHandoverDto,
  SubmitFieldVanLoadRequestDto,
} from './dto/manufacturing-field-desk.dto';

@ApiTags('Manufacturing Field desk')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing/field-desk')
export class ManufacturingFieldDeskController {
  constructor(
    private readonly fieldDesk: ManufacturingFieldDeskService,
    private readonly sales: ManufacturingSalesService,
    private readonly fieldRoutes: ManufacturingFieldRouteService,
  ) {}

  @Get('me')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.read')
  @ApiOperation({ summary: 'Field rep desk context (warehouse, sites, vehicle)' })
  myContext(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.fieldDesk.getMyDeskContext(ctx.tenantId, user.id);
  }

  @Get('my-route')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.read')
  @ApiOperation({ summary: 'Today beat — ordered shops + visit progress' })
  myRoute(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.fieldRoutes.myRouteToday(ctx.tenantId, user.id);
  }

  @Get('routes')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  listRoutes(@GetTenantContext() ctx: TenantContext) {
    return this.fieldRoutes.listRoutes(ctx.tenantId);
  }

  @Post('routes')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  createRoute(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateFieldRouteDto,
  ) {
    return this.fieldRoutes.createRoute(ctx.tenantId, dto, user.id);
  }

  @Patch('routes/:id')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  updateRoute(
    @GetTenantContext() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateFieldRouteDto,
  ) {
    return this.fieldRoutes.updateRoute(ctx.tenantId, id, dto);
  }

  @Post('routes/:id/assign')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  assignRoute(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AssignFieldRouteDto,
  ) {
    return this.fieldRoutes.assignRoute(ctx.tenantId, id, dto, user.id);
  }

  @Get('van-stock')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.read')
  @ApiOperation({ summary: 'Van warehouse stock + inbound transfers' })
  vanStock(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.fieldDesk.getVanStock(ctx.tenantId, user.id);
  }

  @Post('van-load-request')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.read')
  @ApiOperation({ summary: 'Request van load (draft stock transfer to rep warehouse)' })
  vanLoadRequest(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: SubmitFieldVanLoadRequestDto,
  ) {
    return this.fieldDesk.submitVanLoadRequest(ctx.tenantId, user.id, dto);
  }

  @Post('van-transfers/:transferId/receive')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.read')
  @ApiOperation({ summary: 'Receive dispatched stock into van warehouse' })
  receiveVanTransfer(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('transferId') transferId: string,
  ) {
    return this.fieldDesk.receiveVanTransfer(ctx.tenantId, user.id, transferId);
  }

  @Get('my-bills')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.sales.read')
  myBills(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('openOnly') openOnly?: string,
  ) {
    return this.fieldDesk.listMyBills(ctx.tenantId, user.id, { openOnly: openOnly === 'true' });
  }

  @Get('partners/:partnerId/collect-context')
  @RequireAnyPermissions('manufacture.field.desk', 'manufacture.sales.collect')
  @ApiOperation({ summary: 'Party dues for field collect (rep bills + partner outstanding)' })
  partnerCollectContext(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('partnerId') partnerId: string,
  ) {
    return this.fieldDesk.getPartnerCollectContext(ctx.tenantId, user.id, partnerId);
  }

  @Get('admin/overview')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.field.cash.approve', 'manufacture.hrm.manage')
  adminOverview(@GetTenantContext() ctx: TenantContext) {
    return this.fieldDesk.adminOverview(ctx.tenantId);
  }

  @Get('admin/reps')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  listReps(
    @GetTenantContext() ctx: TenantContext,
    @Query('allActive') allActive?: string,
  ) {
    return this.fieldDesk.listFieldReps(ctx.tenantId, { allActive: allActive === 'true' });
  }

  @Post('cash-handovers')
  @RequireAnyPermissions('manufacture.field.cash.handover', 'manufacture.field.desk')
  submitHandover(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: SubmitFieldCashHandoverDto,
  ) {
    return this.fieldDesk.submitCashHandover(ctx.tenantId, user.id, dto);
  }

  @Get('cash-handovers')
  @RequireAnyPermissions(
    'manufacture.field.cash.approve',
    'manufacture.field.cash.owner',
    'manufacture.manage',
  )
  listHandovers(@GetTenantContext() ctx: TenantContext, @Query('status') status?: string) {
    return this.fieldDesk.listCashHandovers(ctx.tenantId, status);
  }

  @Post('cash-handovers/:id/approve-accountant')
  @RequireAnyPermissions('manufacture.field.cash.approve', 'manufacture.manage')
  approveAccountant(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.fieldDesk.approveCashHandoverAccountant(ctx.tenantId, id, user.id);
  }

  @Post('cash-handovers/:id/approve-owner')
  @RequireAnyPermissions('manufacture.field.cash.owner', 'manufacture.manage')
  approveOwner(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.fieldDesk.approveCashHandoverOwner(ctx.tenantId, id, user.id);
  }

  @Post('cash-handovers/:id/reject')
  @RequireAnyPermissions(
    'manufacture.field.cash.approve',
    'manufacture.field.cash.owner',
    'manufacture.manage',
  )
  reject(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RejectFieldCashHandoverDto,
  ) {
    return this.fieldDesk.rejectCashHandover(ctx.tenantId, id, user.id, dto.reason);
  }

  @Post('fleet-assignments')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.hrm.manage')
  assignVehicle(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: AssignFleetVehicleDto,
  ) {
    return this.fieldDesk.assignVehicle(ctx.tenantId, dto, user.id);
  }

  @Get('payments/pending-owner')
  @RequireAnyPermissions('manufacture.field.cash.owner', 'manufacture.manage')
  pendingOwnerPayments(@GetTenantContext() ctx: TenantContext) {
    return this.fieldDesk.listPendingOwnerPayments(ctx.tenantId);
  }

  @Get('payments/pending-accounts')
  @RequireAnyPermissions('manufacture.sales.collect.approve', 'manufacture.field.cash.approve', 'manufacture.manage')
  pendingAccountsPayments(@GetTenantContext() ctx: TenantContext) {
    return this.sales.listPendingPayments(ctx.tenantId);
  }

  @Post('payments/:paymentId/approve-accounts')
  @RequireAnyPermissions('manufacture.sales.collect.approve', 'manufacture.manage')
  approveAccountsPayment(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.sales.approvePayment(ctx, paymentId, user.id);
  }

  @Post('payments/:paymentId/approve-owner')
  @RequireAnyPermissions('manufacture.field.cash.owner', 'manufacture.manage')
  approveOwnerPayment(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.sales.approveOwnerPayment(ctx, paymentId, user.id);
  }
}
