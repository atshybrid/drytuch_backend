import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CafeController } from './cafe.controller';
import { CafePlatformController } from './cafe-platform.controller';
import { CafePlatformService } from './cafe-platform.service';
import { CafeService } from './cafe.service';
import { CafeOrderService } from './cafe-order.service';
import { CafeImageService } from './cafe-image.service';
import { CafeUploadService } from './cafe-upload.service';
import { CafePrintService } from './cafe-print.service';
import { CafePrinterService } from './cafe-printer.service';
import { CafeTvGateway } from './cafe-tv.gateway';
import { CafeTvService } from './cafe-tv.service';
import { CafeInventoryService } from './cafe-inventory.service';
import { CafeStaffService } from './cafe-staff.service';
import { CafeStaffAttendanceService } from './cafe-staff-attendance.service';
import { CafeAccountingService } from './cafe-accounting.service';
import { CafeTeamService } from './cafe-team.service';
import { CafePayrollService } from './cafe-payroll.service';
import { CafePurchaseService } from './cafe-purchase.service';
import { CafeCashService } from './cafe-cash.service';
import { CafeWorkStateService } from './cafe-work-state.service';
import { CafeTreasuryService } from './cafe-treasury.service';
import { CafeBankAccountService } from './cafe-bank-account.service';
import { CafeVoiceBillingService } from './cafe-voice-billing.service';
import { CafeVoiceMenuSearchService } from './cafe-voice-menu-search.service';
import { CafeVoiceAliasService } from './cafe-voice-alias.service';
import { CafeVoiceEngineService } from './cafe-voice-engine.service';
import { CafeVoiceCheckoutService } from './cafe-voice-checkout.service';
import { CafeVoiceStreamGateway } from './cafe-voice-stream.gateway';
import { CafeVoiceGeminiLiveService } from './cafe-voice-gemini-live.service';
import { CafeVoiceAliasAiService } from './cafe-voice-alias-ai.service';

@Module({
  imports: [AuthModule],
  controllers: [CafeController, CafePlatformController],
  providers: [
    CafeService,
    CafePlatformService,
    CafeOrderService,
    CafeTvService,
    CafeTvGateway,
    CafeImageService,
    CafeUploadService,
    CafePrinterService,
    CafePrintService,
    CafeInventoryService,
    CafeStaffService,
    CafeStaffAttendanceService,
    CafeAccountingService,
    CafeTeamService,
    CafePayrollService,
    CafePurchaseService,
    CafeCashService,
    CafeWorkStateService,
    CafeTreasuryService,
    CafeBankAccountService,
    CafeVoiceBillingService,
    CafeVoiceMenuSearchService,
    CafeVoiceAliasService,
    CafeVoiceEngineService,
    CafeVoiceCheckoutService,
    CafeVoiceStreamGateway,
    CafeVoiceGeminiLiveService,
    CafeVoiceAliasAiService,
  ],
  exports: [
    CafeService,
    CafePlatformService,
    CafeOrderService,
    CafeTvService,
    CafeVoiceBillingService,
    CafeVoiceMenuSearchService,
    CafeVoiceAliasService,
  ],
})
export class CafeModule {}
