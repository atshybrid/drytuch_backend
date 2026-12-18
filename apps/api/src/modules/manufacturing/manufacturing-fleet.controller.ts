import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingFleetService } from './manufacturing-fleet.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import {
  ConfirmFleetOdometerLogDto,
  FleetOdometerOcrPreviewDto,
  CreateFleetMaintenanceDto,
  CreateMfgFleetVehicleDto,
  LinkStockTransferFleetDto,
  ReviewFleetOdometerLogDto,
  SubmitFleetOdometerLogDto,
  UpdateMfgFleetVehicleDto,
  UpsertFleetVehicleDocumentDto,
} from './dto/manufacturing-fleet.dto';

@ApiTags('Manufacturing Fleet')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('manufacturing/fleet')
export class ManufacturingFleetController {
  constructor(
    private readonly fleet: ManufacturingFleetService,
    private readonly uploads: ManufacturingUploadService,
  ) {}

  @Get('vehicles')
  @RequireAnyPermissions(
    'manufacture.manage',
    'manufacture.branch.manage',
    'manufacture.branch.sales',
    'manufacture.field.desk',
    'manufacture.fleet.log',
  )
  @ApiOperation({ summary: 'List fleet vehicles (optional branch filter)' })
  listVehicles(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('includeRetired') includeRetired?: string,
  ) {
    return this.fleet.listVehicles(ctx.tenantId, retailBranchId, includeRetired === 'true');
  }

  @Post('vehicles')
  @RequireAnyPermissions('manufacture.manage')
  @ApiOperation({ summary: 'Add fleet vehicle and link branches' })
  createVehicle(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateMfgFleetVehicleDto,
  ) {
    return this.fleet.createVehicle(ctx.tenantId, dto, user.id);
  }

  @Patch('vehicles/:id')
  @RequireAnyPermissions('manufacture.manage')
  updateVehicle(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgFleetVehicleDto,
  ) {
    return this.fleet.updateVehicle(ctx.tenantId, id, dto);
  }

  @Delete('vehicles/:id')
  @RequireAnyPermissions('manufacture.manage')
  @ApiOperation({ summary: 'Retire vehicle (hidden from active fleet lists)' })
  retireVehicle(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.fleet.retireVehicle(ctx.tenantId, id);
  }

  @Post('vehicles/:id/photo')
  @RequireAnyPermissions('manufacture.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload vehicle photo (JPEG/PNG/WebP)' })
  async uploadVehiclePhoto(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const { url } = await this.uploads.saveFleetVehiclePhoto(file, ctx.tenantId);
    return this.fleet.setVehiclePhoto(ctx.tenantId, id, url);
  }

  @Get('dashboard')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.branch.sales', 'manufacture.manage')
  branchDashboard(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId: string,
    @Query('logDate') logDate?: string,
  ) {
    return this.fleet.branchDashboard(ctx.tenantId, retailBranchId, logDate);
  }

  @Get('odometer-logs')
  @RequireAnyPermissions(
    'manufacture.manage',
    'manufacture.reports',
    'manufacture.branch.manage',
    'manufacture.branch.sales',
  )
  listLogs(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId?: string,
    @Query('vehicleId') vehicleId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.fleet.listLogs(ctx.tenantId, { retailBranchId, vehicleId, status, from, to });
  }

  @Post('odometer-logs/ocr-preview')
  @RequireAnyPermissions(
    'manufacture.branch.manage',
    'manufacture.branch.sales',
    'manufacture.manage',
    'manufacture.fleet.log',
    'manufacture.field.desk',
  )
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Live odometer OCR preview (no log saved)' })
  previewOdometerOcr(
    @UploadedFile() photo: Express.Multer.File,
    @Body() dto: FleetOdometerOcrPreviewDto,
  ) {
    return this.fleet.previewOdometerOcr(photo, dto.lastKnownKm);
  }

  @Post('odometer-logs/scan')
  @RequireAnyPermissions(
    'manufacture.branch.manage',
    'manufacture.branch.sales',
    'manufacture.manage',
    'manufacture.fleet.log',
    'manufacture.field.desk',
  )
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload odometer photo — OCR suggests km (confirm next)' })
  scanOdometer(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: SubmitFleetOdometerLogDto,
    @UploadedFile() photo: Express.Multer.File,
  ) {
    return this.fleet.submitOdometerPhoto(ctx.tenantId, user.id, dto, photo);
  }

  @Post('odometer-logs/:id/confirm')
  @RequireAnyPermissions(
    'manufacture.branch.manage',
    'manufacture.branch.sales',
    'manufacture.manage',
    'manufacture.fleet.log',
    'manufacture.field.desk',
  )
  confirmLog(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmFleetOdometerLogDto,
  ) {
    return this.fleet.confirmOdometerLog(ctx.tenantId, id, user.id, dto);
  }

  @Post('odometer-logs/:id/review')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  reviewLog(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewFleetOdometerLogDto,
  ) {
    return this.fleet.reviewLog(ctx.tenantId, id, user.id, dto);
  }

  @Post('maintenance')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage')
  createMaintenance(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateFleetMaintenanceDto,
  ) {
    return this.fleet.createMaintenance(ctx.tenantId, user.id, dto);
  }

  @Get('maintenance')
  @RequireAnyPermissions('manufacture.branch.manage', 'manufacture.manage')
  listMaintenance(
    @GetTenantContext() ctx: TenantContext,
    @Query('vehicleId') vehicleId: string,
  ) {
    return this.fleet.listMaintenance(ctx.tenantId, vehicleId);
  }

  @Get('reports/km')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.branch.sales')
  kmReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    return this.fleet.fleetReport(ctx.tenantId, from, to, retailBranchId);
  }

  @Get('reports/overview')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  @ApiOperation({ summary: 'Fleet overview — km MTD, last service, document alerts per vehicle' })
  overviewReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('retailBranchId') retailBranchId?: string,
  ) {
    return this.fleet.fleetOverviewReport(ctx.tenantId, retailBranchId);
  }

  @Get('vehicles/:id/report')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage', 'manufacture.branch.sales')
  vehicleReport(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('logDate') logDate?: string,
  ) {
    return this.fleet.getVehicleReport(ctx.tenantId, id, logDate);
  }

  @Get('vehicles/:id/documents')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  listDocuments(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleet.listVehicleDocuments(ctx.tenantId, id);
  }

  @Post('vehicles/:id/documents')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  upsertDocument(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertFleetVehicleDocumentDto,
  ) {
    return this.fleet.upsertVehicleDocument(ctx.tenantId, id, user.id, dto);
  }

  @Post('vehicles/:vehicleId/documents/:documentId/file')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  async uploadDocumentFile(
    @GetTenantContext() ctx: TenantContext,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const docs = await this.fleet.listVehicleDocuments(ctx.tenantId, vehicleId);
    const found = (docs.documents as Array<{ id: string }>).some((d) => d.id === documentId);
    if (!found) throw new NotFoundException('Document not found for this vehicle');
    const { url } = await this.uploads.saveFleetVehicleDocument(file, ctx.tenantId);
    return this.fleet.setVehicleDocumentFile(ctx.tenantId, documentId, url);
  }

  @Delete('documents/:documentId')
  @RequireAnyPermissions('manufacture.manage')
  deleteDocument(
    @GetTenantContext() ctx: TenantContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.fleet.deleteVehicleDocument(ctx.tenantId, documentId);
  }

  @Post('stock-transfers/:transferId/link-vehicle')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.branch.manage')
  linkTransfer(
    @GetTenantContext() ctx: TenantContext,
    @Param('transferId', ParseUUIDPipe) transferId: string,
    @Body() dto: LinkStockTransferFleetDto,
  ) {
    return this.fleet.linkStockTransfer(ctx.tenantId, transferId, dto.fleetVehicleId);
  }
}
