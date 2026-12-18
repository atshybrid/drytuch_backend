import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { WorkspaceController } from './workspace.controller';
import { WorkspacePlatformController } from './workspace-platform.controller';
import { WorkspacePlatformService } from './workspace-platform.service';
import { WorkspaceService } from './workspace.service';
import { WorkspaceLeaseService } from './workspace-lease.service';
import { WorkspaceBillingService } from './workspace-billing.service';
import { WorkspaceAccountingService } from './workspace-accounting.service';
import { WorkspaceUploadService } from './workspace-upload.service';
import { WorkspaceVacantFeedService } from './workspace-vacant-feed.service';
import { WorkspaceTeamService } from './workspace-team.service';
import { WorkspaceLandlordService } from './workspace-landlord.service';

@Module({
  imports: [AuthModule, WhatsAppModule, EmailModule],
  controllers: [WorkspaceController, WorkspacePlatformController],
  providers: [
    WorkspaceService,
    WorkspaceLeaseService,
    WorkspaceBillingService,
    WorkspaceAccountingService,
    WorkspaceUploadService,
    WorkspacePlatformService,
    WorkspaceVacantFeedService,
    WorkspaceTeamService,
    WorkspaceLandlordService,
  ],
  exports: [
    WorkspaceService,
    WorkspaceLeaseService,
    WorkspaceBillingService,
    WorkspaceAccountingService,
    WorkspacePlatformService,
  ],
})
export class WorkspaceModule {}
