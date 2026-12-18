import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { KnowledgeEmbeddingService } from './knowledge-embedding.service';
import type { AgentKnowledgeChunk } from '../manufacturing/manufacturing-agent-knowledge.data';

export type KnowledgeSearchHit = {
  id: string;
  content: string;
  metricHint: string | null;
  score: number;
};

@Injectable()
export class KnowledgeRetrievalService {
  private readonly logger = new Logger(KnowledgeRetrievalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly embeddings: KnowledgeEmbeddingService,
  ) {}

  vectorEnabled(): boolean {
    const flag = this.config.get<string>('KNOWLEDGE_VECTOR_ENABLED');
    if (flag === 'false' || flag === '0') return false;
    return this.embeddings.isConfigured();
  }

  async searchChunks(opts: {
    question: string;
    industryCode: string;
    tenantId: string;
    limit?: number;
  }): Promise<KnowledgeSearchHit[]> {
    if (!this.vectorEnabled()) return [];

    const limit = opts.limit ?? 6;
    const embedded = await this.embeddings.embedTexts([opts.question]);
    if (!embedded?.vectors[0]?.length) return [];

    const vecLiteral = `[${embedded.vectors[0].join(',')}]`;
    const industry = opts.industryCode?.trim() || '*';

    try {
      const rows = await this.prisma.$queryRawUnsafe<
        Array<{ id: string; content: string; metric_hint: string | null; score: number }>
      >(
        `SELECT c.id, c.content, c.metric_hint,
                1 - (c.embedding <=> $1::vector) AS score
         FROM knowledge.chunks c
         WHERE c.embedding IS NOT NULL
           AND (
             (c.scope = 'PLATFORM' AND (c.industry_code = $2 OR c.industry_code = '*'))
             OR (c.scope = 'TENANT' AND c.tenant_id = $3::uuid)
           )
         ORDER BY c.embedding <=> $1::vector
         LIMIT $4`,
        vecLiteral,
        industry,
        opts.tenantId,
        limit,
      );
      return rows.map((r) => ({
        id: r.id,
        content: r.content,
        metricHint: r.metric_hint,
        score: Number(r.score),
      }));
    } catch (e) {
      this.logger.debug(
        `Vector search skipped (pgvector/migration?): ${e instanceof Error ? e.message : e}`,
      );
      return [];
    }
  }

  hitsToAgentChunks(hits: KnowledgeSearchHit[]): AgentKnowledgeChunk[] {
    return hits.map((h, i) => ({
      id: `vec-${h.id.slice(0, 8)}-${i}`,
      phrases: '',
      metric: (h.metricHint as AgentKnowledgeChunk['metric']) || 'help',
      snippet: h.content.slice(0, 1200),
    }));
  }
}
