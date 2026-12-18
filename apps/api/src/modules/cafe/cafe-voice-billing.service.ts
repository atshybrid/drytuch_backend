import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CafeVoiceCartSessionStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CafeVoiceCommandAction, CafeVoiceCommandDto } from './dto/cafe-voice.dto';
import { computeCafeOrderLine, sumCafeDraftTotals } from './cafe-order-pricing.util';
import { searchCafeMenuCandidates } from './cafe-voice-menu-match.util';
import { CafeVoiceMenuSearchService } from './cafe-voice-menu-search.service';
import {
  isOrdinalFirstChoice,
  isOrdinalNthChoice,
  parseVoiceProductPhrase,
  splitVoiceOrderItems,
} from './cafe-voice-phrase.util';
import {
  extractCafeVoiceIntent,
  isVoiceRemoveConfirmNo,
  isVoiceRemoveConfirmYes,
} from './cafe-voice-intent.util';
import { menuTextsEquivalent } from './cafe-voice-normalize.util';
import type { VoiceDraftLineSnapshot, VoiceUndoSnapshot } from './cafe-voice-undo.util';
import { CafeVoiceEngineService } from './cafe-voice-engine.service';
import { CafeVoiceUtteranceDto } from './dto/cafe-voice-engine.dto';
import { normalizeCafeVoiceTranscript } from './cafe-voice-stt-normalize.util';
import { buildCafeVoiceTranscribePrompt } from './cafe-voice-industry-prompt.util';
import { CafeVoiceAliasAiService } from './cafe-voice-alias-ai.service';

export const CAFE_VOICE_MAX_QUANTITY = 99;

const PENDING_CONFIRM_REMOVE = 'CONFIRM_REMOVE:';
const PENDING_CONFIRM_CLEAR = 'CONFIRM_CLEAR_CART';

export type CafeVoiceDraftLineDto = {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  gstPercent: number;
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
};

export type CafeVoiceCommandResponse = {
  sessionId: string;
  commandId: string;
  success: boolean;
  action: CafeVoiceCommandAction;
  draft: {
    lines: CafeVoiceDraftLineDto[];
    subtotal: number;
    tax: number;
    total: number;
  };
  confidence: number | null;
  needsDisambiguation: boolean;
  candidates: Array<{ menuItemId: string; name: string; score: number }>;
  assistantReply: string;
  suggestedAlias?: { spoken: string; resolvedName: string };
  idempotentReplay?: boolean;
};

type SessionRow = {
  id: string;
  pendingQuery?: string | null;
  pendingCandidatesJson?: Prisma.JsonValue;
};

export type CafeVoiceUtteranceResponse = {
  transcript: string;
  ignored: boolean;
  reason?: string;
  sttReason?: string;
} & Partial<CafeVoiceCommandResponse>;

@Injectable()
export class CafeVoiceBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuSearch: CafeVoiceMenuSearchService,
    private readonly voiceEngine: CafeVoiceEngineService,
    private readonly voiceAliasAi: CafeVoiceAliasAiService,
  ) {}

  async processUtterance(
    tenantId: string,
    userId: string,
    dto: CafeVoiceUtteranceDto,
  ): Promise<CafeVoiceUtteranceResponse> {
    let transcript = dto.transcript?.trim();

    if (!transcript) {
      const audio = dto.audioBase64?.trim();
      if (!audio) throw new BadRequestException('transcript or audioBase64 required');
      const voiceCtx = await this.voiceAliasAi.getTenantVoiceContext(tenantId);
      const transcribePrompt = buildCafeVoiceTranscribePrompt(
        voiceCtx,
        dto.menuHint ?? '',
      );
      const tr = await this.voiceEngine.transcribe({
        audioBase64: audio,
        mimeType: dto.mimeType,
        menuHint: dto.menuHint,
        transcribePrompt,
      });
      if (tr.ignored) {
        return {
          transcript: tr.transcript,
          ignored: true,
          reason: tr.reason ?? 'no_speech',
          sttReason: tr.reason,
        };
      }
      transcript = tr.transcript;
    }

    transcript = normalizeCafeVoiceTranscript(transcript);

    const session = await this.getSession(tenantId, userId, dto.sessionId);
    const pending = session.pendingCandidates ?? [];
    const pendingQuery = session.pendingQuery ?? '';

    if (pendingQuery.startsWith(PENDING_CONFIRM_REMOVE)) {
      const spokenProduct = pendingQuery.slice(PENDING_CONFIRM_REMOVE.length);
      if (isVoiceRemoveConfirmYes(transcript)) {
        const result = await this.applyCommand(tenantId, userId, {
          sessionId: dto.sessionId,
          commandId: dto.commandId,
          action: CafeVoiceCommandAction.REMOVE_ITEM,
          spokenName: spokenProduct,
          confirmDestructive: true,
        });
        return { transcript, ignored: false, ...result };
      }
      if (isVoiceRemoveConfirmNo(transcript)) {
        await this.clearPendingQuery(tenantId, userId, dto.sessionId);
        const draft = session.draft;
        return {
          transcript,
          ignored: false,
          success: true,
          sessionId: dto.sessionId,
          commandId: dto.commandId,
          action: CafeVoiceCommandAction.ADD_ITEM,
          draft,
          needsDisambiguation: false,
          candidates: [],
          assistantReply: 'సరే, తీసివేయలేదు.',
          confidence: null,
        };
      }
    }

    if (pendingQuery === PENDING_CONFIRM_CLEAR) {
      if (isVoiceRemoveConfirmYes(transcript)) {
        const result = await this.applyCommand(tenantId, userId, {
          sessionId: dto.sessionId,
          commandId: dto.commandId,
          action: CafeVoiceCommandAction.CLEAR_CART,
          confirmDestructive: true,
        });
        return { transcript, ignored: false, ...result };
      }
      if (isVoiceRemoveConfirmNo(transcript)) {
        await this.clearPendingQuery(tenantId, userId, dto.sessionId);
        return {
          transcript,
          ignored: false,
          success: true,
          sessionId: dto.sessionId,
          commandId: dto.commandId,
          action: CafeVoiceCommandAction.ADD_ITEM,
          draft: session.draft,
          needsDisambiguation: false,
          candidates: [],
          assistantReply: 'సరే, cart clear చేయలేదు.',
          confidence: null,
        };
      }
    }

    const itemParts = splitVoiceOrderItems(transcript);
    let lastResult: CafeVoiceCommandResponse | null = null;

    for (let i = 0; i < itemParts.length; i++) {
      const part = itemParts[i];
      const partText =
        part.quantity != null ? `${part.quantity} ${part.productText}` : part.productText;
      const intent = extractCafeVoiceIntent(partText, {
        hasPendingCandidates: dto.hasPendingCandidates && i === 0,
      });
      if (intent.ignored) continue;

      const command = this.intentToCommandDto(
        dto.sessionId,
        `${dto.commandId}-${i}`,
        intent,
        dto.hasPendingCandidates && i === 0 ? pending : [],
      );
      lastResult = await this.applyCommand(tenantId, userId, command);
      if (lastResult.needsDisambiguation || lastResult.success === false) {
        return { transcript, ignored: false, ...lastResult };
      }
    }

    if (lastResult) {
      return { transcript, ignored: false, ...lastResult };
    }

    const intent = extractCafeVoiceIntent(transcript, {
      hasPendingCandidates: dto.hasPendingCandidates,
    });
    if (intent.ignored) {
      const draft = session.draft;
      return {
        transcript,
        ignored: false,
        success: false,
        sessionId: dto.sessionId,
        commandId: dto.commandId,
        action: CafeVoiceCommandAction.ADD_ITEM,
        draft,
        needsDisambiguation: true,
        candidates: [],
        assistantReply: 'ఏ item కావాలి? పేరు మళ్లీ స్పష్టంగా చెప్పండి.',
        confidence: null,
      };
    }

    const command = this.intentToCommandDto(
      dto.sessionId,
      dto.commandId,
      intent,
      dto.hasPendingCandidates ? pending : [],
    );
    const result = await this.applyCommand(tenantId, userId, command);
    return { transcript, ignored: false, ...result };
  }

  private async clearPendingQuery(tenantId: string, userId: string, sessionId: string) {
    const session = await this.loadSession(tenantId, userId, sessionId);
    await this.prisma.cafeVoiceCartSession.update({
      where: { id: session.id },
      data: { pendingQuery: null, pendingCandidatesJson: Prisma.DbNull },
    });
  }

  private intentToCommandDto(
    sessionId: string,
    commandId: string,
    intent: ReturnType<typeof extractCafeVoiceIntent>,
    pendingCandidates: Array<{ menuItemId: string; name: string; score: number }>,
  ): CafeVoiceCommandDto {
    if (intent.ignored || !intent.action) {
      throw new BadRequestException('No billable intent');
    }
    let action = intent.action;
    let spokenName = intent.spokenName;
    let menuItemId = intent.menuItemId;
    let quantity = intent.quantity;

    if (intent.ordinalChoice && pendingCandidates.length) {
      const pick = pendingCandidates[intent.ordinalChoice - 1];
      if (pick) {
        menuItemId = pick.menuItemId;
        action = CafeVoiceCommandAction.ADD_ITEM;
        spokenName = undefined;
        quantity = quantity ?? 1;
      }
    }

    return {
      sessionId,
      commandId,
      action,
      spokenName,
      menuItemId,
      quantity,
    };
  }

  async createSession(tenantId: string, userId: string) {
    const session = await this.prisma.cafeVoiceCartSession.create({
      data: { tenantId, userId, status: CafeVoiceCartSessionStatus.ACTIVE },
      include: { lines: true },
    });
    return this.serializeSession(session);
  }

  async getSession(tenantId: string, userId: string, sessionId: string) {
    const session = await this.loadSession(tenantId, userId, sessionId);
    return this.serializeSession(session);
  }

  async clearSession(tenantId: string, userId: string, sessionId: string) {
    await this.prisma.$transaction(async (tx) => {
      const session = await this.loadSessionTx(tx, tenantId, userId, sessionId);
      if (session.status !== CafeVoiceCartSessionStatus.ACTIVE) {
        throw new BadRequestException('Session is not active');
      }
      await tx.cafeVoiceCartLine.deleteMany({ where: { sessionId: session.id } });
      await tx.cafeVoiceCartSession.update({
        where: { id: session.id },
        data: {
          status: CafeVoiceCartSessionStatus.CLEARED,
          version: { increment: 1 },
          pendingQuery: null,
          pendingCandidatesJson: Prisma.DbNull,
        },
      });
    });
    return { ok: true as const, sessionId };
  }

  async applyCommand(
    tenantId: string,
    userId: string,
    dto: CafeVoiceCommandDto,
  ): Promise<CafeVoiceCommandResponse> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.cafeVoiceCommandReceipt.findUnique({
        where: {
          sessionId_commandId: { sessionId: dto.sessionId, commandId: dto.commandId },
        },
      });
      if (existing) {
        const cached = existing.responseJson as CafeVoiceCommandResponse;
        return { ...cached, idempotentReplay: true };
      }

      const session = await this.loadSessionTx(tx, tenantId, userId, dto.sessionId);
      if (session.status !== CafeVoiceCartSessionStatus.ACTIVE) {
        throw new BadRequestException('Voice cart session is not active');
      }

      const { response, undoSnapshot } = await this.executeCommand(tx, tenantId, session, dto);

      await tx.cafeVoiceCommandReceipt.create({
        data: {
          tenantId,
          sessionId: session.id,
          commandId: dto.commandId,
          action: dto.action,
          responseJson: response as unknown as Prisma.InputJsonValue,
          undoSnapshot: undoSnapshot ?? Prisma.DbNull,
        },
      });

      await tx.cafeVoiceCartSession.update({
        where: { id: session.id },
        data: {
          version: { increment: 1 },
          lastCommandId: dto.commandId,
        },
      });

      return response;
    });
  }

  private async executeCommand(
    tx: Prisma.TransactionClient,
    tenantId: string,
    session: SessionRow,
    dto: CafeVoiceCommandDto,
  ): Promise<{ response: CafeVoiceCommandResponse; undoSnapshot?: VoiceUndoSnapshot }> {
    if (dto.action === CafeVoiceCommandAction.UNDO) {
      return this.executeUndo(tx, tenantId, session, dto);
    }

    if (dto.action === CafeVoiceCommandAction.CLEAR_CART) {
      if (!dto.confirmDestructive) {
        await tx.cafeVoiceCartSession.update({
          where: { id: session.id },
          data: { pendingQuery: PENDING_CONFIRM_CLEAR },
        });
        const draft = await this.buildDraft(tx, session.id);
        return {
          response: this.wrapResponse(dto, draft, {
            confidence: null,
            needsDisambiguation: true,
            success: false,
            candidates: [],
            assistantReply:
              'మొత్తం cart clear చేయాలా? "అవును" అని చెప్పండి. cancel కోసం "కాదు".',
          }),
        };
      }
      const beforeLines = await this.snapshotAllLines(tx, session.id);
      await tx.cafeVoiceCartLine.deleteMany({ where: { sessionId: session.id } });
      await this.clearPending(tx, session.id);
      const draft = await this.buildDraft(tx, session.id);
      return {
        response: this.wrapResponse(dto, draft, {
          confidence: 1,
          needsDisambiguation: false,
          candidates: [],
          assistantReply: 'సరే, cart clear చేశాను.',
        }),
        undoSnapshot: { kind: 'CLEAR_CART', lines: beforeLines },
      };
    }

    let menuItemId = dto.menuItemId;
    let confidence: number | null = null;
    let matchedAliasId: string | undefined;
    let suggestedAlias: { spoken: string; resolvedName: string } | undefined;
    let parsedQty = dto.quantity;

    const needsResolve =
      dto.action === CafeVoiceCommandAction.ADD_ITEM ||
      dto.action === CafeVoiceCommandAction.UPDATE_QUANTITY ||
      dto.action === CafeVoiceCommandAction.REMOVE_ITEM ||
      dto.action === CafeVoiceCommandAction.CLEAR_ITEM;

    if (needsResolve && !menuItemId && dto.spokenName?.trim()) {
      const resolved = await this.resolveSpoken(
        tx,
        tenantId,
        session,
        dto.spokenName.trim(),
      );
      if (resolved.parsedQty != null && parsedQty == null) {
        parsedQty = resolved.parsedQty;
      }
      if (resolved.menuItemId) {
        menuItemId = resolved.menuItemId;
        confidence = resolved.confidence;
        matchedAliasId = resolved.matchedAliasId;
      } else if (resolved.needsDisambiguation) {
        await tx.cafeVoiceCartSession.update({
          where: { id: session.id },
          data: {
            pendingQuery: resolved.productQuery,
            pendingCandidatesJson: resolved.candidates as Prisma.InputJsonValue,
          },
        });
        const draft = await this.buildDraft(tx, session.id);
        return {
          response: this.wrapResponse(dto, draft, {
            confidence: resolved.candidates[0]?.score ?? null,
            needsDisambiguation: true,
            candidates: resolved.candidates,
            assistantReply: resolved.assistantReply,
          }),
        };
      } else {
        const draft = await this.buildDraft(tx, session.id);
        return {
          response: this.wrapResponse(dto, draft, {
            confidence: null,
            needsDisambiguation: true,
            success: false,
            candidates: [],
            assistantReply: 'అంశం కనిపించలేదు. item పేరు మళ్లీ చెప్పండి.',
          }),
        };
      }
    }

    if (
      dto.action === CafeVoiceCommandAction.ADD_ITEM ||
      dto.action === CafeVoiceCommandAction.UPDATE_QUANTITY ||
      dto.action === CafeVoiceCommandAction.REMOVE_ITEM ||
      dto.action === CafeVoiceCommandAction.CLEAR_ITEM
    ) {
      if (!menuItemId) {
        throw new BadRequestException('menuItemId or spokenName is required');
      }
      const menuItem = await this.assertMenuItem(tx, tenantId, menuItemId);
      await this.clearPending(tx, session.id);

      if (
        dto.action === CafeVoiceCommandAction.REMOVE_ITEM ||
        dto.action === CafeVoiceCommandAction.CLEAR_ITEM
      ) {
        if (!dto.confirmDestructive) {
          const label = dto.spokenName?.trim() || menuItem.name;
          await tx.cafeVoiceCartSession.update({
            where: { id: session.id },
            data: { pendingQuery: `${PENDING_CONFIRM_REMOVE}${label}` },
          });
          const draft = await this.buildDraft(tx, session.id);
          return {
            response: this.wrapResponse(dto, draft, {
              confidence: null,
              needsDisambiguation: true,
              success: false,
              candidates: [],
              assistantReply: `${menuItem.name} తీసేయాలా? "అవును" అని చెప్పండి.`,
            }),
          };
        }
        const before = await this.snapshotLine(tx, session.id, menuItemId);
        await tx.cafeVoiceCartLine.deleteMany({
          where: { sessionId: session.id, menuItemId },
        });
        const draft = await this.buildDraft(tx, session.id);
        this.menuSearch.bumpAliasUsage(matchedAliasId);
        return {
          response: this.wrapResponse(dto, draft, {
            confidence: confidence ?? 1,
            needsDisambiguation: false,
            candidates: [],
            assistantReply: `సరే, ${menuItem.name} తీసేశాను.`,
            suggestedAlias,
          }),
          undoSnapshot: { kind: 'LINE', changes: [{ menuItemId, before }] },
        };
      }

      const qty = this.parseQuantity(parsedQty, dto.action);
      const computed = computeCafeOrderLine(menuItem, qty);
      const before = await this.snapshotLine(tx, session.id, menuItemId);

      if (dto.action === CafeVoiceCommandAction.UPDATE_QUANTITY) {
        await tx.cafeVoiceCartLine.upsert({
          where: { sessionId_menuItemId: { sessionId: session.id, menuItemId } },
          create: this.lineCreateData(session.id, menuItem, computed),
          update: this.lineUpdateData(menuItem, computed),
        });
        const draft = await this.buildDraft(tx, session.id);
        this.menuSearch.bumpAliasUsage(matchedAliasId);
        return {
          response: this.wrapResponse(dto, draft, {
            confidence: confidence ?? 1,
            needsDisambiguation: false,
            candidates: [],
            assistantReply: `సరే, ${menuItem.name} ${qty} చేశాను.`,
            suggestedAlias,
          }),
          undoSnapshot: { kind: 'LINE', changes: [{ menuItemId, before }] },
        };
      }

      const existingLine = await tx.cafeVoiceCartLine.findUnique({
        where: { sessionId_menuItemId: { sessionId: session.id, menuItemId } },
      });
      const newQty = existingLine ? Number(existingLine.quantity) + qty : qty;
      const merged = computeCafeOrderLine(menuItem, newQty);
      await tx.cafeVoiceCartLine.upsert({
        where: { sessionId_menuItemId: { sessionId: session.id, menuItemId } },
        create: this.lineCreateData(session.id, menuItem, merged),
        update: this.lineUpdateData(menuItem, merged),
      });

      const draft = await this.buildDraft(tx, session.id);
      if (dto.spokenName && matchedAliasId === undefined) {
        suggestedAlias = { spoken: dto.spokenName.trim(), resolvedName: menuItem.name };
      }
      this.menuSearch.bumpAliasUsage(matchedAliasId);
      if (
        dto.action === CafeVoiceCommandAction.ADD_ITEM &&
        dto.spokenName?.trim() &&
        (confidence ?? 1) >= 0.82
      ) {
        this.menuSearch.learnSpokenAlias(tenantId, menuItemId, dto.spokenName.trim());
      }
      return {
        response: this.wrapResponse(dto, draft, {
          confidence: confidence ?? 1,
          needsDisambiguation: false,
          candidates: [],
          assistantReply: '',
          suggestedAlias,
        }),
        undoSnapshot: { kind: 'LINE', changes: [{ menuItemId, before }] },
      };
    }

    throw new BadRequestException(`Unsupported action: ${dto.action}`);
  }

  private async executeUndo(
    tx: Prisma.TransactionClient,
    tenantId: string,
    session: SessionRow,
    dto: CafeVoiceCommandDto,
  ) {
    const last = await tx.cafeVoiceCommandReceipt.findFirst({
      where: {
        sessionId: session.id,
        tenantId,
        undoneAt: null,
        action: { not: CafeVoiceCommandAction.UNDO },
        NOT: { undoSnapshot: { equals: Prisma.DbNull } },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!last?.undoSnapshot) {
      throw new BadRequestException('Nothing to undo');
    }

    const snap = last.undoSnapshot as VoiceUndoSnapshot;
    await this.applyUndoSnapshot(tx, session.id, snap);
    await tx.cafeVoiceCommandReceipt.update({
      where: { id: last.id },
      data: { undoneAt: new Date() },
    });

    const draft = await this.buildDraft(tx, session.id);
    return {
      response: this.wrapResponse(dto, draft, {
        confidence: 1,
        needsDisambiguation: false,
        candidates: [],
        assistantReply: 'సరే, చివరి మార్పు undo చేశాను.',
      }),
    };
  }

  private async applyUndoSnapshot(
    tx: Prisma.TransactionClient,
    sessionId: string,
    snap: VoiceUndoSnapshot,
  ) {
    if (snap.kind === 'CLEAR_CART') {
      await tx.cafeVoiceCartLine.deleteMany({ where: { sessionId } });
      for (const line of snap.lines) {
        await tx.cafeVoiceCartLine.create({
          data: {
            sessionId,
            menuItemId: line.menuItemId,
            itemName: line.itemName,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            gstPercent: line.gstPercent,
            lineSubtotal: line.lineSubtotal,
            taxAmount: line.taxAmount,
            lineTotal: line.lineTotal,
          },
        });
      }
      return;
    }

    for (const change of snap.changes) {
      if (!change.before) {
        await tx.cafeVoiceCartLine.deleteMany({
          where: { sessionId, menuItemId: change.menuItemId },
        });
        continue;
      }
      const b = change.before;
      await tx.cafeVoiceCartLine.upsert({
        where: { sessionId_menuItemId: { sessionId, menuItemId: change.menuItemId } },
        create: {
          sessionId,
          menuItemId: b.menuItemId,
          itemName: b.itemName,
          quantity: b.quantity,
          unitPrice: b.unitPrice,
          gstPercent: b.gstPercent,
          lineSubtotal: b.lineSubtotal,
          taxAmount: b.taxAmount,
          lineTotal: b.lineTotal,
        },
        update: {
          itemName: b.itemName,
          quantity: b.quantity,
          unitPrice: b.unitPrice,
          gstPercent: b.gstPercent,
          lineSubtotal: b.lineSubtotal,
          taxAmount: b.taxAmount,
          lineTotal: b.lineTotal,
        },
      });
    }
  }

  private async resolveSpoken(
    tx: Prisma.TransactionClient,
    tenantId: string,
    session: SessionRow,
    spokenRaw: string,
  ) {
    const parsed = parseVoiceProductPhrase(spokenRaw);
    let productQuery = parsed.productText;

    const pending = this.readPendingCandidates(session);
    if (pending.length > 0) {
      if (isOrdinalFirstChoice(spokenRaw)) {
        return {
          menuItemId: pending[0].menuItemId,
          confidence: pending[0].score,
          parsedQty: parsed.quantity,
          needsDisambiguation: false,
          candidates: pending,
          productQuery,
          assistantReply: '',
        };
      }
      const nth = isOrdinalNthChoice(spokenRaw);
      if (nth != null && nth >= 1 && nth <= pending.length) {
        const pick = pending[nth - 1];
        return {
          menuItemId: pick.menuItemId,
          confidence: pick.score,
          parsedQty: parsed.quantity,
          needsDisambiguation: false,
          candidates: pending,
          productQuery,
          assistantReply: '',
        };
      }
      const byId = pending.find((c) => menuTextsEquivalent(spokenRaw, c.name));
      if (byId) {
        return {
          menuItemId: byId.menuItemId,
          confidence: byId.score,
          parsedQty: parsed.quantity,
          needsDisambiguation: false,
          candidates: pending,
          productQuery,
          assistantReply: '',
        };
      }
    }

    const bundle = await this.loadMenuBundleTx(tx, tenantId, productQuery);
    const match = searchCafeMenuCandidates(productQuery, bundle.items, bundle.aliases);

    if (match.needsDisambiguation || !match.best) {
      const candidates = match.candidates.map((c) => ({
        menuItemId: c.menuItemId,
        name: c.name,
        score: c.score,
      }));
      return {
        menuItemId: null,
        confidence: candidates[0]?.score ?? null,
        parsedQty: parsed.quantity,
        needsDisambiguation: candidates.length > 1,
        candidates,
        productQuery,
        assistantReply:
          candidates.length > 1
            ? `ఏ ${candidates.slice(0, 2).map((c) => c.name).join(' లేదా ')} కావాలి?`
            : 'అంశం కనిపించలేదు. మళ్లీ చెప్పండి.',
      };
    }

    return {
      menuItemId: match.best.menuItemId,
      confidence: match.best.score,
      matchedAliasId: match.best.matchedAliasId,
      parsedQty: parsed.quantity,
      needsDisambiguation: false,
      candidates: match.candidates.map((c) => ({
        menuItemId: c.menuItemId,
        name: c.name,
        score: c.score,
      })),
      productQuery,
      assistantReply: '',
    };
  }

  private readPendingCandidates(session: SessionRow) {
    const raw = session.pendingCandidatesJson;
    if (!raw || !Array.isArray(raw)) return [];
    return raw as Array<{ menuItemId: string; name: string; score: number }>;
  }

  private async loadMenuBundleTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    productQuery: string,
  ) {
    const items = await tx.cafeMenuItem.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      take: 250,
      select: { id: true, name: true, slug: true, isActive: true, deletedAt: true },
    });
    const ids = items.map((i) => i.id);
    const aliases = ids.length
      ? await tx.cafeMenuItemAlias.findMany({
          where: { tenantId, menuItemId: { in: ids } },
          select: { id: true, menuItemId: true, normalizedAlias: true, status: true },
        })
      : [];
    const match = searchCafeMenuCandidates(productQuery, items, aliases, 3);
    if (match.candidates.length > 0) {
      const hitIds = new Set(match.candidates.map((c) => c.menuItemId));
      return {
        items: items.filter((i) => hitIds.has(i.id)),
        aliases: aliases.filter((a) => hitIds.has(a.menuItemId)),
      };
    }
    return { items, aliases };
  }

  private async clearPending(tx: Prisma.TransactionClient, sessionId: string) {
    await tx.cafeVoiceCartSession.update({
      where: { id: sessionId },
      data: { pendingQuery: null, pendingCandidatesJson: Prisma.DbNull },
    });
  }

  private parseQuantity(quantity: number | undefined, action: CafeVoiceCommandAction): number {
    if (quantity === undefined || quantity === null) {
      if (action === CafeVoiceCommandAction.ADD_ITEM) return 1;
      throw new BadRequestException('quantity is required');
    }
    if (!Number.isFinite(quantity) || Number.isNaN(quantity)) {
      throw new BadRequestException('Invalid quantity');
    }
    const q = Math.floor(Number(quantity));
    if (q <= 0) throw new BadRequestException('Quantity must be positive');
    if (q > CAFE_VOICE_MAX_QUANTITY) {
      throw new BadRequestException(`Quantity cannot exceed ${CAFE_VOICE_MAX_QUANTITY}`);
    }
    return q;
  }

  private async snapshotLine(
    tx: Prisma.TransactionClient,
    sessionId: string,
    menuItemId: string,
  ): Promise<VoiceDraftLineSnapshot | null> {
    const line = await tx.cafeVoiceCartLine.findUnique({
      where: { sessionId_menuItemId: { sessionId, menuItemId } },
    });
    if (!line) return null;
    return {
      menuItemId: line.menuItemId,
      itemName: line.itemName,
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
      gstPercent: Number(line.gstPercent),
      lineSubtotal: Number(line.lineSubtotal),
      taxAmount: Number(line.taxAmount),
      lineTotal: Number(line.lineTotal),
    };
  }

  private async snapshotAllLines(tx: Prisma.TransactionClient, sessionId: string) {
    const lines = await tx.cafeVoiceCartLine.findMany({ where: { sessionId } });
    return lines.map((line) => ({
      menuItemId: line.menuItemId,
      itemName: line.itemName,
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
      gstPercent: Number(line.gstPercent),
      lineSubtotal: Number(line.lineSubtotal),
      taxAmount: Number(line.taxAmount),
      lineTotal: Number(line.lineTotal),
    }));
  }

  private lineCreateData(
    sessionId: string,
    menuItem: { id: string; name: string; gstPercent: Prisma.Decimal },
    computed: ReturnType<typeof computeCafeOrderLine>,
  ): Prisma.CafeVoiceCartLineCreateInput {
    return {
      session: { connect: { id: sessionId } },
      menuItem: { connect: { id: menuItem.id } },
      itemName: menuItem.name,
      quantity: computed.quantity,
      unitPrice: computed.unitPrice,
      gstPercent: menuItem.gstPercent,
      lineSubtotal: computed.lineSubtotal,
      taxAmount: computed.taxAmount,
      lineTotal: computed.lineTotal,
    };
  }

  private lineUpdateData(
    menuItem: { name: string; gstPercent: Prisma.Decimal },
    computed: ReturnType<typeof computeCafeOrderLine>,
  ): Prisma.CafeVoiceCartLineUpdateInput {
    return {
      itemName: menuItem.name,
      quantity: computed.quantity,
      unitPrice: computed.unitPrice,
      gstPercent: menuItem.gstPercent,
      lineSubtotal: computed.lineSubtotal,
      taxAmount: computed.taxAmount,
      lineTotal: computed.lineTotal,
    };
  }

  private async assertMenuItem(
    tx: Prisma.TransactionClient,
    tenantId: string,
    menuItemId: string,
  ) {
    const menuItem = await tx.cafeMenuItem.findFirst({
      where: { id: menuItemId, tenantId, isActive: true, deletedAt: null },
    });
    if (!menuItem) throw new BadRequestException('Invalid or inactive menu item');
    return menuItem;
  }

  private async buildDraft(tx: Prisma.TransactionClient, sessionId: string) {
    const lines = await tx.cafeVoiceCartLine.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
    });
    const dtoLines: CafeVoiceDraftLineDto[] = lines.map((l) => ({
      menuItemId: l.menuItemId,
      itemName: l.itemName,
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      gstPercent: Number(l.gstPercent),
      lineSubtotal: Number(l.lineSubtotal),
      taxAmount: Number(l.taxAmount),
      lineTotal: Number(l.lineTotal),
    }));
    const totals = sumCafeDraftTotals(
      dtoLines.map((l) => ({
        lineSubtotal: l.lineSubtotal,
        taxAmount: l.taxAmount,
        lineTotal: l.lineTotal,
      })),
    );
    return { lines: dtoLines, ...totals };
  }

  private wrapResponse(
    dto: CafeVoiceCommandDto,
    draft: { lines: CafeVoiceDraftLineDto[]; subtotal: number; tax: number; total: number },
    meta: {
      confidence: number | null;
      needsDisambiguation: boolean;
      success?: boolean;
      candidates: Array<{ menuItemId: string; name: string; score: number }>;
      assistantReply: string;
      suggestedAlias?: { spoken: string; resolvedName: string };
    },
  ): CafeVoiceCommandResponse {
    return {
      sessionId: dto.sessionId,
      commandId: dto.commandId,
      success: meta.success ?? !meta.needsDisambiguation,
      action: dto.action,
      draft: {
        lines: draft.lines,
        subtotal: draft.subtotal,
        tax: draft.tax,
        total: draft.total,
      },
      confidence: meta.confidence,
      needsDisambiguation: meta.needsDisambiguation,
      candidates: meta.candidates,
      assistantReply: meta.assistantReply,
      suggestedAlias: meta.suggestedAlias,
    };
  }

  private async loadSession(tenantId: string, userId: string, sessionId: string) {
    const session = await this.prisma.cafeVoiceCartSession.findFirst({
      where: { id: sessionId, tenantId },
      include: { lines: { orderBy: { createdAt: 'asc' } } },
    });
    if (!session) throw new NotFoundException('Voice cart session not found');
    if (session.userId !== userId) throw new ForbiddenException('Not your voice cart session');
    return session;
  }

  private async loadSessionTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    userId: string,
    sessionId: string,
  ) {
    const session = await tx.cafeVoiceCartSession.findFirst({
      where: { id: sessionId, tenantId },
      include: { lines: true },
    });
    if (!session) throw new NotFoundException('Voice cart session not found');
    if (session.userId !== userId) throw new ForbiddenException('Not your voice cart session');
    return session;
  }

  private serializeSession(session: {
    id: string;
    status: CafeVoiceCartSessionStatus;
    orderId?: string | null;
    finalizedAt?: Date | null;
    version: number;
    lastCommandId: string | null;
    pendingQuery?: string | null;
    pendingCandidatesJson?: Prisma.JsonValue;
    createdAt: Date;
    updatedAt: Date;
    lines: Array<{
      menuItemId: string;
      itemName: string;
      quantity: Prisma.Decimal;
      unitPrice: Prisma.Decimal;
      gstPercent: Prisma.Decimal;
      lineSubtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      lineTotal: Prisma.Decimal;
    }>;
  }) {
    const lines: CafeVoiceDraftLineDto[] = session.lines.map((l) => ({
      menuItemId: l.menuItemId,
      itemName: l.itemName,
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      gstPercent: Number(l.gstPercent),
      lineSubtotal: Number(l.lineSubtotal),
      taxAmount: Number(l.taxAmount),
      lineTotal: Number(l.lineTotal),
    }));
    const totals = sumCafeDraftTotals(
      lines.map((l) => ({
        lineSubtotal: l.lineSubtotal,
        taxAmount: l.taxAmount,
        lineTotal: l.lineTotal,
      })),
    );
    const pending = this.readPendingCandidates(session);
    return {
      sessionId: session.id,
      status: session.status,
      orderId: session.orderId ?? null,
      finalizedAt: session.finalizedAt ?? null,
      version: session.version,
      lastCommandId: session.lastCommandId,
      pendingQuery: session.pendingQuery ?? null,
      pendingCandidates: pending,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      draft: { lines, subtotal: totals.subtotal, tax: totals.tax, total: totals.total },
    };
  }
}
