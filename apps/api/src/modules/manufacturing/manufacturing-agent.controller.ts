import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { RequireAnyPermissions } from '../../common/decorators/auth.decorator';
import type { AuthenticatedUser } from '@gumasta/types';
import { AGENT_ENTRY_PERMISSIONS } from './manufacturing-agent-access.util';
import type { TenantContext } from '@gumasta/types';
import { ManufacturingAgentDeskService } from './manufacturing-agent-desk.service';
import { resolveAgentQuery } from './manufacturing-agent-conversation.util';
import { MfgAgentAskDto } from './dto/manufacturing-agent.dto';
import { AiService } from '../ai/ai.service';
import { ManufacturingVoiceBillingService } from './manufacturing-voice-billing.service';

@ApiTags('manufacturing-agent')
@Controller('manufacturing/agent')
export class ManufacturingAgentController {
  constructor(
    private readonly agent: ManufacturingAgentDeskService,
    private readonly ai: AiService,
    private readonly voiceBilling: ManufacturingVoiceBillingService,
  ) {}

  @Get('desk')
  @RequireAnyPermissions(...AGENT_ENTRY_PERMISSIONS)
  @ApiOperation({ summary: 'Business desk snapshot — sales, expenses, GST, profit by branch & GST company' })
  desk(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.agent.composeDesk(ctx.tenantId, { from, to, legalEntityId });
  }

  @Post('ask')
  @RequireAnyPermissions(...AGENT_ENTRY_PERMISSIONS)
  @ApiOperation({ summary: 'Ask business question — answers in ₹ from live branch P&L (no hallucinated numbers)' })
  async ask(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body() dto: MfgAgentAskDto,
  ) {
    const entities = await this.agent.listScopeEntities(ctx.tenantId);
    const resolved = resolveAgentQuery({
      question: dto.question ?? '',
      messages: dto.messages,
      session: dto.session,
      legalEntities: entities,
    });
    const from = dto.from ?? resolved.period.from;
    const to = dto.to ?? resolved.period.to;
    const legalEntityId =
      dto.legalEntityId ??
      (resolved.scopeLegalEntityId !== undefined ? resolved.scopeLegalEntityId ?? undefined : undefined);

    const desk = await this.agent.composeDesk(ctx.tenantId, {
      from,
      to,
      legalEntityId,
    });
    const result = await this.agent.converse(ctx, dto.question ?? '', desk, {
      messages: dto.messages,
      session: dto.session,
      legalEntityId,
      language: dto.language,
      permissions: user.permissions ?? [],
    });
    return { desk, ...result, ttsHeadline: this.agent.ttsHeadline(result.answer, result.focus) };
  }

  @Get('export/csv')
  @RequireAnyPermissions(...AGENT_ENTRY_PERMISSIONS)
  @ApiOperation({ summary: 'Download branch P&L desk as CSV' })
  async exportCsv(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const desk = await this.agent.composeDesk(ctx.tenantId, { from, to, legalEntityId });
    const { csv, filename } = this.agent.exportDeskCsv(desk);
    res?.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res?.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }

  @Get('export/report')
  @RequireAnyPermissions(...AGENT_ENTRY_PERMISSIONS)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @ApiOperation({ summary: 'Printable HTML report (Save as PDF from browser)' })
  async exportReport(
    @GetTenantContext() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const desk = await this.agent.composeDesk(ctx.tenantId, { from, to, legalEntityId });
    return this.agent.exportDeskPdfHtml(desk).html;
  }

  @Post('voice-transcribe')
  @RequireAnyPermissions(...AGENT_ENTRY_PERMISSIONS)
  @ApiOperation({
    summary: 'Transcribe voice only (JSON base64 — mobile Gumasta agent)',
  })
  voiceTranscribe(
    @Body()
    body: {
      audioBase64: string;
      mimeType?: string;
    },
  ) {
    return this.voiceBilling.transcribeVoiceOnly(body);
  }

  @Post('ask-voice')
  @RequireAnyPermissions(...AGENT_ENTRY_PERMISSIONS)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Voice question → transcript + business answer (Whisper via AI service)' })
  async askVoice(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('legalEntityId') legalEntityId?: string,
    @Query('language') language?: 'te' | 'en' | 'hi' | 'auto',
  ) {
    const { text: transcript } = await this.ai.transcribeVoice(file, language ?? 'auto');
    const entities = await this.agent.listScopeEntities(ctx.tenantId);
    const resolved = resolveAgentQuery({
      question: transcript,
      legalEntities: entities,
    });
    const scopeEntity =
      legalEntityId ??
      (resolved.scopeLegalEntityId !== undefined ? resolved.scopeLegalEntityId ?? undefined : undefined);
    const desk = await this.agent.composeDesk(ctx.tenantId, {
      from: resolved.period.from,
      to: resolved.period.to,
      legalEntityId: scopeEntity,
    });
    const result = await this.agent.converse(ctx, transcript, desk, {
      legalEntityId: scopeEntity,
      permissions: user.permissions ?? [],
    });
    return {
      transcript,
      desk,
      ...result,
      ttsHeadline: this.agent.ttsHeadline(result.answer, result.focus),
    };
  }
}
