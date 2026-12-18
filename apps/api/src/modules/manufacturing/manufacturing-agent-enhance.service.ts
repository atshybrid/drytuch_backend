import { Injectable, Logger } from '@nestjs/common';
import type { TenantContext } from '@gumasta/types';
import { AiService } from '../ai/ai.service';
import type { AgentDeskPayload } from './manufacturing-agent-desk.service';
import type { AgentKnowledgeChunk } from './manufacturing-agent-knowledge.data';
import type { AgentReplyLanguage } from './manufacturing-agent-conversation.util';

@Injectable()
export class ManufacturingAgentEnhanceService {
  private readonly logger = new Logger(ManufacturingAgentEnhanceService.name);

  constructor(private readonly ai: AiService) {}

  /** Merge manufacturing desk into generic business context and ask Gemini (when AI service is up). */
  async tryAssistantAnswer(
    ctx: TenantContext,
    question: string,
    desk: AgentDeskPayload,
    authoritativeAnswer: string,
    ragChunks: AgentKnowledgeChunk[],
    language: AgentReplyLanguage = 'auto',
    mode: 'rephrase' | 'intent' = 'rephrase',
  ): Promise<{ answer: string; usedAi: boolean }> {
    try {
      const businessContext = await this.ai.getBusinessContext(ctx);
      const payload = {
        ...businessContext,
        manufacturingAgentDesk: {
          period: desk.period,
          scope: desk.scope,
          totals: desk.totals,
          gst: desk.gst,
          branches: desk.branches.slice(0, 40),
          byLegalEntity: desk.byLegalEntity.map((g) => ({
            legalName: g.legalName,
            totals: g.totals,
            branchCount: g.branches.length,
          })),
          attendance: desk.attendance,
          note: desk.note,
        },
        agentKnowledgeSnippets: ragChunks.map((c) => c.snippet),
        authoritativeNumbersAnswer: authoritativeAnswer,
      };
      const instruction =
        mode === 'intent'
          ? `${question}\n\nClassify the user intent (attendance, sales, gst, profit, discount, help). ` +
            'Reply with ONE short clarifying question in the user language if intent is unclear. ' +
            'If clear, say which topic only — do not invent ₹ numbers.'
          : `${question}\n\nRephrase authoritativeNumbersAnswer only. ` +
            'Keep every ₹ amount and count identical. ' +
            'Answer ONLY the topic already in authoritativeNumbersAnswer — do NOT add sales, GST, or profit if not in that text. ' +
            (language === 'te'
              ? 'Write the full answer in Telugu (తెలుగు).'
              : 'Match the user language (Telugu if they used Telugu).');
      const result = await this.ai.askAssistantWithContext(instruction, payload, language);
      const text = result.answer?.trim();
      if (text && text.length > 20) {
        return { answer: text, usedAi: true };
      }
    } catch (e) {
      this.logger.debug(`AI assistant fallback skipped: ${String(e)}`);
    }
    return { answer: authoritativeAnswer, usedAi: false };
  }
}
