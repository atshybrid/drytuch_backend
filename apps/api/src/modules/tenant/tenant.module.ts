import { Module } from '@nestjs/common';
import { TenantController } from './tenant.controller';
import { TenantService } from './tenant.service';
import { TenantRepository } from './repositories/tenant.repository';
import { BusinessUnitController } from './business-unit.controller';
import { BusinessUnitService } from './business-unit.service';
import { BranchController } from './branch.controller';
import { BranchService } from './branch.service';
import { WarehouseController } from './warehouse.controller';
import { WarehouseService } from './warehouse.service';
import { LegalEntityService } from './legal-entity.service';

@Module({
  controllers: [
    TenantController,
    BusinessUnitController,
    BranchController,
    WarehouseController,
  ],
  providers: [
    TenantService,
    TenantRepository,
    BusinessUnitService,
    BranchService,
    WarehouseService,
    LegalEntityService,
  ],
  exports: [TenantService, TenantRepository, LegalEntityService, BusinessUnitService],
})
export class TenantModule {}
