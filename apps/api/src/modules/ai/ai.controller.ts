import {
  Controller,
  Get,
  Post,
  Body,
  UploadedFile,
  UseInterceptors,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiOkResponse,
  ApiQuery,
} from '@nestjs/swagger';
import { AiService } from './ai.service';
import { AssistantAskDto, ResolveProductDto, LearnAliasDto, SmartParseDto } from './dto/ai.dto';
import {
  AiCapabilitiesResponseDto,
  AssistantAnswerResponseDto,
  OcrRawTextResponseDto,
  PurchaseDraftResponseDto,
  SalesDraftResponseDto,
} from './dto/ai-response.dto';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../common/decorators/swagger.decorator';

const FILE_SCHEMA = {
  schema: {
    type: 'object',
    properties: { file: { type: 'string', format: 'binary' } },
  },
};

@ApiTags('AI')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('capabilities')
  @RequirePermissions('ai.assistant.use')
  @ApiOperation({ summary: 'AI engine status (PaddleOCR, Whisper, Gemini)' })
  @ApiOkResponse({ type: AiCapabilitiesResponseDto })
  getCapabilities() {
    return this.aiService.getCapabilities();
  }

  @Get('business-context')
  @RequirePermissions('ai.assistant.use')
  @ApiOperation({
    summary: 'Tenant business snapshot for AI',
    description: 'Stock, dues, low stock, recent movements — used by assistant.',
  })
  getBusinessContext(@GetTenantContext() ctx: TenantContext) {
    return this.aiService.getBusinessContext(ctx);
  }

  @Post('purchase/scan-invoice')
  @RequirePermissions('ai.ocr.use')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_SCHEMA)
  @ApiOperation({
    summary: 'Invoice photo → purchase entry draft',
    description:
      'Upload supplier bill image. OCR (PaddleOCR local / Gemini vision) + Gemini structuring. Returns editable purchase draft with matched vendor/products.',
  })
  @ApiOkResponse({ type: PurchaseDraftResponseDto, description: 'Purchase draft — confirm later via purchase API' })
  scanPurchaseInvoice(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.aiService.scanPurchaseInvoice(ctx, file);
  }

  @Post('ocr/raw-text')
  @RequirePermissions('ai.ocr.use')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_SCHEMA)
  @ApiOperation({
    summary: 'OCR raw text only (live preview)',
    description:
      'Returns line-by-line OCR text without Gemini parsing. Each line includes isLikelyItemLine heuristic for mobile green highlight. Use before full scan-invoice.',
  })
  @ApiOkResponse({ type: OcrRawTextResponseDto })
  ocrRawText(@UploadedFile() file: Express.Multer.File) {
    return this.aiService.ocrRawText(file);
  }

  @Post('sales/voice-invoice')
  @RequirePermissions('ai.voice.use')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_SCHEMA)
  @ApiQuery({ name: 'language', required: false, enum: ['te', 'en', 'hi', 'auto'], description: 'Spoken language — use te for Telugu orders' })
  @ApiOperation({
    summary: 'Voice → sales invoice draft',
    description:
      'Gemini listens to audio + reads your shop catalog together (best accuracy). Falls back to transcribe + parse. Pass language=te for Telugu.',
  })
  @ApiOkResponse({ type: SalesDraftResponseDto, description: 'Sales draft — confirm later via sales API' })
  voiceToSalesInvoice(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
    @Query('language') language?: 'te' | 'en' | 'hi' | 'auto',
  ) {
    return this.aiService.voiceToSalesInvoice(ctx, file, language ?? 'te');
  }

  @Post('sales/smart-parse')
  @RequirePermissions('ai.voice.use')
  @ApiOperation({
    summary: 'Re-parse edited transcript with shop catalog',
    description:
      'After user edits garbled transcript, send text + catalog context to Gemini for corrected product lines.',
  })
  @ApiOkResponse({ type: SalesDraftResponseDto })
  smartParseSalesTranscript(@GetTenantContext() ctx: TenantContext, @Body() dto: SmartParseDto) {
    return this.aiService.smartParseSalesTranscript(ctx, dto.transcript, dto.language ?? 'te');
  }

  @Post('sales/resolve-product')
  @RequirePermissions('ai.voice.use')
  @ApiOperation({
    summary: 'Search catalog for ambiguous voice line',
    description:
      'When user says "tea powder" and multiple brands match, call this to show picker options before save.',
  })
  resolveProduct(@GetTenantContext() ctx: TenantContext, @Body() dto: ResolveProductDto) {
    return this.aiService.resolveProducts(ctx, dto.query, dto.limit ?? 8);
  }

  @Post('sales/learn-alias')
  @RequirePermissions('ai.voice.use')
  @ApiOperation({
    summary: 'Train voice alias after user picks a product',
    description:
      'When user selects Gemini from tea powder list, send alias "tep powder" → saved to searchAliases for next time.',
  })
  learnAlias(@GetTenantContext() ctx: TenantContext, @Body() dto: LearnAliasDto) {
    return this.aiService.learnAlias(ctx, dto.productId, dto.alias, dto.variantId);
  }

  @Post('voice/transcribe')
  @RequirePermissions('ai.voice.use')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_SCHEMA)
  @ApiQuery({ name: 'language', required: false, enum: ['te', 'en', 'hi', 'auto'] })
  @ApiOperation({ summary: 'Audio → plain text (Whisper local)' })
  transcribeVoice(
    @UploadedFile() file: Express.Multer.File,
    @Query('language') language?: 'te' | 'en' | 'hi' | 'auto',
  ) {
    return this.aiService.transcribeVoice(file, language ?? 'auto');
  }

  @Post('assistant/ask')
  @RequirePermissions('ai.assistant.use')
  @ApiOperation({
    summary: 'Business AI assistant (text)',
    description:
      'Ask anything: "ఈరోజు business ఎంత?", "ఎవరికి due ఉంది?", "stock ఎంత ఉంది?". Answers from live tenant data + Gemini.',
  })
  @ApiOkResponse({ type: AssistantAnswerResponseDto })
  askAssistant(@GetTenantContext() ctx: TenantContext, @Body() dto: AssistantAskDto) {
    return this.aiService.askAssistant(ctx, dto.question, dto.language ?? 'auto');
  }

  @Post('assistant/ask-voice')
  @RequirePermissions('ai.assistant.use')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiQuery({ name: 'language', required: false, enum: ['te', 'en', 'hi', 'auto'] })
  @ApiOperation({
    summary: 'Business AI assistant (voice)',
    description: 'Speak your question → Whisper → Gemini answer with business context.',
  })
  @ApiOkResponse({ type: AssistantAnswerResponseDto, description: 'Includes transcript field' })
  askAssistantByVoice(
    @GetTenantContext() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File,
    @Query('language') language?: 'te' | 'en' | 'hi' | 'auto',
  ) {
    return this.aiService.askAssistantByVoice(ctx, file, language ?? 'auto');
  }
}
