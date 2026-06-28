import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse, ApiParam } from '@nestjs/swagger';
import { BusinessPartnerService } from './business-partner.service';
import { GstinLookupService } from './gstin-lookup.service';
import {
  CreateBusinessPartnerDto,
  UpdateBusinessPartnerDto,
  PartnerSearchQueryDto,
  AssignRolesDto,
  UpdateCreditDto,
  AssignSalesmanDto,
  AssignTagsDto,
  PartnerAddressDto,
  PartnerContactDto,
  PartnerTerritoryDto,
} from './dto/business-partner.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { GetTenantContext } from '../../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../../common/decorators/swagger.decorator';

@ApiTags('Business Partners')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('partners')
export class BusinessPartnerController {
  constructor(
    private readonly partnerService: BusinessPartnerService,
    private readonly gstinLookupService: GstinLookupService,
  ) {}

  @Post()
  @RequirePermissions('partner.create')
  @ApiOperation({
    summary: 'Create business partner',
    description:
      'Create customer, vendor, or both via `roles`: CUSTOMER | VENDOR | CUSTOMER_VENDOR | TRANSPORTER | AGENT. **Permission:** `partner.create`',
  })
  @ApiOkResponse({ description: 'Partner with roles, addresses, contacts, credit info' })
  create(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateBusinessPartnerDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.create(ctx, dto, user.id);
  }

  @Get('search')
  @RequirePermissions('partner.read')
  @ApiOperation({
    summary: 'Search partners by name, mobile, GSTIN, PAN, code, tags, route',
  })
  search(@GetTenantContext() ctx: TenantContext, @Query() query: PartnerSearchQueryDto) {
    return this.partnerService.search(ctx, query);
  }

  @Get('gstin-lookup/:gstin')
  @RequirePermissions('partner.read')
  @ApiOperation({
    summary: 'Verify GSTIN and fetch registered business details',
    description:
      'Calls gstincheck.co.in using `GSTIN_CHECK_API_KEY` from env. Use when creating vendor/customer to auto-fill legal name and address.',
  })
  @ApiParam({ name: 'gstin', example: '36AARCA1657P1ZY' })
  @ApiOkResponse({
    description: 'GSTIN details mapped for partner create form',
    schema: {
      example: {
        gstin: '36AARCA1657P1ZY',
        legalName: 'AMOGHNYA TECH SOLUTIONS PRIVATE LIMITED',
        tradeName: 'AMOGHNYA TECH SOLUTIONS PRIVATE LIMITED',
        status: 'Active',
        dealerType: 'Regular',
        registrationDate: '03/10/2018',
        constitution: 'Private Limited Company',
        natureOfBusiness: ['Supplier of Services'],
        address: {
          full: '4th Floor, Flat Number 401, VBR Enclave...',
          line1: '0, Near Ashwarya Bank, Addagutta Society',
          city: 'Hyderabad',
          district: 'Medchal Malkajgiri',
          state: 'Telangana',
          pincode: '500072',
        },
      },
    },
  })
  lookupGstin(@Param('gstin') gstin: string) {
    return this.gstinLookupService.lookup(gstin);
  }

  @Get()
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'List business partners with quick filters' })
  findAll(@GetTenantContext() ctx: TenantContext, @Query() query: PartnerSearchQueryDto) {
    return this.partnerService.findAll(ctx, query);
  }

  @Get(':id')
  @RequirePermissions('partner.read')
  @ApiOperation({ summary: 'Get business partner by ID' })
  findOne(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.partnerService.findOne(ctx, id);
  }

  @Put(':id')
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Update business partner' })
  update(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessPartnerDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.update(ctx, id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('partner.delete')
  @ApiOperation({ summary: 'Soft delete business partner' })
  remove(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.remove(ctx, id, user.id);
  }

  @Put(':id/roles')
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Replace partner roles (CUSTOMER, VENDOR, etc.)' })
  assignRoles(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRolesDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.assignRoles(ctx, id, dto, user.id);
  }

  @Put(':id/credit')
  @RequirePermissions('partner.credit-control')
  @ApiOperation({ summary: 'Update credit limit' })
  updateCredit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCreditDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.updateCredit(ctx, id, dto, user.id);
  }

  @Post(':id/salesmen')
  @RequirePermissions('partner.route-assign')
  @ApiOperation({ summary: 'Assign salesman to partner' })
  assignSalesman(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignSalesmanDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.assignSalesman(ctx, id, dto, user.id);
  }

  @Put(':id/tags')
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Assign tags to partner' })
  assignTags(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignTagsDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.assignTags(ctx, id, dto, user.id);
  }

  @Post(':id/addresses')
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Add address' })
  addAddress(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartnerAddressDto,
  ) {
    return this.partnerService.addAddress(ctx, id, dto);
  }

  @Post(':id/contacts')
  @RequirePermissions('partner.update')
  @ApiOperation({ summary: 'Add contact person' })
  addContact(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartnerContactDto,
  ) {
    return this.partnerService.addContact(ctx, id, dto);
  }

  @Post(':id/territories')
  @RequirePermissions('partner.route-assign')
  @ApiOperation({ summary: 'Assign territory / route to partner' })
  assignTerritory(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartnerTerritoryDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.partnerService.assignTerritory(ctx, id, dto, user.id);
  }
}
