import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import type { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { KnowledgeScope } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { KnowledgeIngestService } from './knowledge-ingest.service';
import { KnowledgeRetrievalService } from './knowledge-retrieval.service';
import { KnowledgeTrainingService } from './knowledge-training.service';
import {
  KnowledgeRecordTrainingDto,
  KnowledgeSearchDto,
  KnowledgeTenantDocumentDto,
  KnowledgeTrainingPatchDto,
} from './dto/knowledge.dto';
import { chunkTextForKnowledge } from './knowledge-chunk.util';

@ApiTags('knowledge')
@ApiBearerAuth()
@Controller('knowledge')
export class KnowledgeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ingest: KnowledgeIngestService,
    private readonly retrieval: KnowledgeRetrievalService,
    private readonly training: KnowledgeTrainingService,
  ) {}

  @Post('search')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage')
  async search(@GetTenantContext() ctx: TenantContext, @Body() body: KnowledgeSearchDto) {
    const industryCode = await this.resolveIndustryCode(ctx.tenantId);
    const hits = await this.retrieval.searchChunks({
      question: body.q,
      industryCode,
      tenantId: ctx.tenantId,
      limit: body.limit ?? 6,
    });
    return { hits, vectorEnabled: this.retrieval.vectorEnabled() };
  }

  @Post('tenant/documents')
  @RequireAnyPermissions('manufacture.manage')
  async tenantDocument(@GetTenantContext() ctx: TenantContext, @Body() body: KnowledgeTenantDocumentDto) {
    const industryCode = await this.resolveIndustryCode(ctx.tenantId);
    const chunks = chunkTextForKnowledge(body.body).map((content, chunkIndex) => ({
      content,
      chunkIndex,
    }));
    const sourceKey = `tenant:${ctx.tenantId}:md:${body.title.slice(0, 80)}`;
    return this.ingest.upsertDocument({
      scope: KnowledgeScope.TENANT,
      industryCode,
      tenantId: ctx.tenantId,
      title: body.title,
      sourceKind: 'tenant_markdown',
      sourceKey,
      lang: body.lang ?? 'en',
      chunks,
    });
  }

  @Post('training/examples')
  @RequireAnyPermissions('manufacture.read', 'manufacture.manage')
  async recordTraining(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() body: KnowledgeRecordTrainingDto,
  ) {
    const industryCode = await this.resolveIndustryCode(ctx.tenantId);
    return this.training.recordExample({
      tenantId: ctx.tenantId,
      industryCode,
      messages: body.messages,
      sourceSessionId: body.sourceSessionId,
      sourceUserId: user?.id,
      qualityScore: body.qualityScore,
    });
  }

  @Patch('training/examples/:id')
  @RequireAnyPermissions('manufacture.manage')
  async patchTraining(
    @GetTenantContext() ctx: TenantContext,
    @Param('id') id: string,
    @Body() body: KnowledgeTrainingPatchDto,
  ) {
    return this.training.updateExampleStatus(id, ctx.tenantId, body);
  }

  @Get('training/export')
  @RequireAnyPermissions('manufacture.manage')
  async exportTraining(
    @Query('industry') industry: string | undefined,
    @Res() res: Response,
  ) {
    const jsonl = await this.training.exportApprovedJsonl(industry?.trim());
    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="gumasta-training-${industry ?? 'all'}.jsonl"`,
    );
    res.send(jsonl || '');
  }

  private async resolveIndustryCode(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { industry: { select: { code: true } } },
    });
    return tenant?.industry?.code ?? '*';
  }
}
