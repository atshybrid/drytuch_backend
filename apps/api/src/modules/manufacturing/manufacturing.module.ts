import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';
import { InventoryModule } from '../inventory/inventory.module';
import { PurchaseModule } from '../purchase/purchase.module';
import { BusinessPartnerModule } from '../partner/business-partner/business-partner.module';
import { ManufacturingController } from './manufacturing.controller';
import { ManufacturingService } from './manufacturing.service';
import { ManufacturingAccountingService } from './manufacturing-accounting.service';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import { ManufacturingTreasuryBankService } from './manufacturing-treasury-bank.service';
import { ManufacturingProcurementService } from './manufacturing-procurement.service';
import { ManufacturingProcureV2Service } from './manufacturing-procure-v2.service';
import { ManufacturingTraceService } from './manufacturing-trace.service';
import { ManufacturingProcessingService } from './manufacturing-processing.service';
import { ManufacturingPartnerService } from './manufacturing-partner.service';
import { ManufacturingSalesService } from './manufacturing-sales.service';
import { ManufacturingUploadService } from './manufacturing-upload.service';
import { ManufacturingFinanceService } from './manufacturing-finance.service';
import { ManufacturingExpenseService, ManufacturingReportsService } from './manufacturing-ops.service';
import { ManufacturingHrmService } from './manufacturing-hrm.service';
import { ManufacturingHrmTeamService } from './manufacturing-hrm-team.service';
import { ManufacturingHrmAdvancedService } from './manufacturing-hrm-advanced.service';
import { ManufacturingHrmAttendanceService } from './manufacturing-hrm-attendance.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingBranchIncentiveService } from './manufacturing-branch-incentive.service';
import { ManufacturingBranchAuditService } from './manufacturing-branch-audit.service';
import { ManufacturingBranchReportsService } from './manufacturing-branch-reports.service';
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';
import { ManufacturingBranchDiscountService } from './manufacturing-branch-discount.service';
import { ManufacturingBranchCounterService } from './manufacturing-branch-counter.service';
import { ManufacturingBranchReorderSchedulerService } from './manufacturing-branch-reorder-scheduler.service';
import { ManufacturingBranchMonthlySchedulerService } from './manufacturing-branch-monthly-scheduler.service';
import { ManufacturingEmployeeMovementService } from './manufacturing-employee-movement.service';
import { ManufacturingVoiceBillingService } from './manufacturing-voice-billing.service';
import { GstPortalModule } from '../gst-portal/gst-portal.module';
import { EwayBillModule } from '../eway-bill/eway-bill.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { EmailModule } from '../email/email.module';
import { TenantModule } from '../tenant/tenant.module';
import { AiModule } from '../ai/ai.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { ManufacturingOrgController } from './manufacturing-org.controller';
import { ManufacturingOrgService } from './manufacturing-org.service';
import { ManufacturingOrgFinanceService } from './manufacturing-org-finance.service';
import { ManufacturingInterCompanyService } from './manufacturing-inter-company.service';
import { ManufacturingOrgProvisionService } from './manufacturing-org-provision.service';
import { ManufacturingDevWipeService } from './manufacturing-dev-wipe.service';
import { ManufacturingFleetService } from './manufacturing-fleet.service';
import { ManufacturingFleetController } from './manufacturing-fleet.controller';
import { ManufacturingFieldDeskController } from './manufacturing-field-desk.controller';
import { ManufacturingFieldDeskService } from './manufacturing-field-desk.service';
import { ManufacturingFieldRouteService } from './manufacturing-field-route.service';
import { ManufacturingBranchAuditorDeskController } from './manufacturing-branch-auditor-desk.controller';
import { ManufacturingBranchAuditorDeskService } from './manufacturing-branch-auditor-desk.service';
import { ManufacturingBranchFacilityOpsController } from './manufacturing-branch-facility-ops.controller';
import { ManufacturingBranchFacilityOpsService } from './manufacturing-branch-facility-ops.service';
import { ManufacturingTradeDepotDeskController } from './manufacturing-trade-depot-desk.controller';
import { ManufacturingTradeDepotDeskService } from './manufacturing-trade-depot-desk.service';
import { ManufacturingAgentController } from './manufacturing-agent.controller';
import { ManufacturingAgentDeskService } from './manufacturing-agent-desk.service';
import { ManufacturingAgentEnhanceService } from './manufacturing-agent-enhance.service';
import { ManufacturingFgLabelService } from './manufacturing-fg-label.service';
import { ManufacturingRetailSaleReturnService } from './manufacturing-retail-sale-return.service';
import { ManufacturingPaymentCollectService } from './manufacturing-payment-collect.service';

@Module({
  imports: [AuthModule, TenantModule, InventoryModule, PurchaseModule, BusinessPartnerModule, GstPortalModule, EwayBillModule, WhatsAppModule, EmailModule, AiModule, KnowledgeModule],
  controllers: [
    ManufacturingController,
    ManufacturingOrgController,
    ManufacturingFleetController,
    ManufacturingFieldDeskController,
    ManufacturingBranchAuditorDeskController,
    ManufacturingBranchFacilityOpsController,
    ManufacturingTradeDepotDeskController,
    ManufacturingAgentController,
  ],
  providers: [
    ManufacturingOrgService,
    ManufacturingOrgFinanceService,
    ManufacturingInterCompanyService,
    ManufacturingOrgProvisionService,
    ManufacturingService,
    ManufacturingAccountingService,
    ManufacturingTreasuryService,
    ManufacturingTreasuryBankService,
    ManufacturingProcurementService,
    ManufacturingProcureV2Service,
    ManufacturingTraceService,
    ManufacturingProcessingService,
    ManufacturingPartnerService,
    ManufacturingSalesService,
    ManufacturingFinanceService,
    ManufacturingHrmAdvancedService,
    ManufacturingHrmService,
    ManufacturingHrmAttendanceService,
    ManufacturingHrmTeamService,
    ManufacturingExpenseService,
    ManufacturingReportsService,
    ManufacturingUploadService,
    ManufacturingWarehouseService,
    ManufacturingBranchService,
    ManufacturingBranchIncentiveService,
    ManufacturingBranchAuditService,
    ManufacturingBranchReportsService,
    ManufacturingBranchOpsService,
    ManufacturingBranchDiscountService,
    ManufacturingBranchCounterService,
    ManufacturingBranchReorderSchedulerService,
    ManufacturingBranchMonthlySchedulerService,
    ManufacturingEmployeeMovementService,
    ManufacturingVoiceBillingService,
    ManufacturingDevWipeService,
    ManufacturingFleetService,
    ManufacturingFieldDeskService,
    ManufacturingFieldRouteService,
    ManufacturingBranchAuditorDeskService,
    ManufacturingBranchFacilityOpsService,
    ManufacturingTradeDepotDeskService,
    ManufacturingAgentDeskService,
    ManufacturingAgentEnhanceService,
    ManufacturingFgLabelService,
    ManufacturingRetailSaleReturnService,
    ManufacturingPaymentCollectService,
  ],
  exports: [
    ManufacturingService,
    ManufacturingWarehouseService,
    ManufacturingBranchService,
    ManufacturingBranchIncentiveService,
    ManufacturingBranchAuditService,
    ManufacturingBranchReportsService,
    ManufacturingBranchOpsService,
    ManufacturingBranchCounterService,
    ManufacturingPaymentCollectService,
    ManufacturingTreasuryService,
  ],
})
export class ManufacturingModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('manufacturing');
  }
}
