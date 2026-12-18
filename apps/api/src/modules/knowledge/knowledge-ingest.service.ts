import { Injectable } from '@nestjs/common';
import { KnowledgeScope } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { KnowledgeEmbeddingService } from './knowledge-embedding.service';

export type IngestChunkInput = {
  content: string;
  chunkIndex: number;
  metricHint?: string | null;
  phrases?: string | null;
};

export type IngestDocumentInput = {
  scope: KnowledgeScope;
  industryCode: string;
  tenantId?: string | null;
  title: string;
  sourceKind: string;
  sourceKey: string;
  lang?: string;
  chunks: IngestChunkInput[];
};

@Injectable()
export class KnowledgeIngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: KnowledgeEmbeddingService,
  ) {}

  async upsertDocument(input: IngestDocumentInput): Promise<{ documentId: string; chunkCount: number }> {
    const tenantId = input.scope === 'TENANT' ? input.tenantId : null;
    if (input.scope === 'TENANT' && !tenantId) {
      throw new Error('tenantId required for TENANT scope');
    }

    const docId = await this.ensureDocument(input, tenantId);

    await this.prisma.$executeRaw`
      DELETE FROM knowledge.chunks WHERE document_id = ${docId}::uuid
    `;

    const texts = input.chunks.map((c) => c.content);
    const emb = await this.embeddings.embedTexts(texts);
    const model = emb?.model ?? null;

    for (let i = 0; i < input.chunks.length; i++) {
      const c = input.chunks[i];
      const vector = emb?.vectors[i];
      if (vector?.length) {
        const vecLiteral = `[${vector.join(',')}]`;
        await this.insertChunk({
          docId,
          scope: input.scope,
          industryCode: input.industryCode,
          tenantId,
          chunk: c,
          vecLiteral,
          model,
        });
      } else {
        await this.insertChunk({
          docId,
          scope: input.scope,
          industryCode: input.industryCode,
          tenantId,
          chunk: c,
          vecLiteral: null,
          model: null,
        });
      }
    }

    return { documentId: docId, chunkCount: input.chunks.length };
  }

  private async ensureDocument(
    input: IngestDocumentInput,
    tenantId: string | null | undefined,
  ): Promise<string> {
    const existing = await this.prisma.knowledgeDocument.findFirst({
      where: {
        scope: input.scope,
        sourceKey: input.sourceKey,
        tenantId: input.scope === 'TENANT' ? tenantId ?? undefined : null,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (existing) {
      await this.prisma.knowledgeDocument.update({
        where: { id: existing.id },
        data: {
          title: input.title,
          industryCode: input.industryCode,
          lang: input.lang ?? 'en',
        },
      });
      return existing.id;
    }

    const created = await this.prisma.knowledgeDocument.create({
      data: {
        scope: input.scope,
        industryCode: input.industryCode,
        tenantId: input.scope === 'TENANT' ? tenantId ?? undefined : undefined,
        title: input.title,
        sourceKind: input.sourceKind,
        sourceKey: input.sourceKey,
        lang: input.lang ?? 'en',
      },
    });
    return created.id;
  }

  private async insertChunk(args: {
    docId: string;
    scope: KnowledgeScope;
    industryCode: string;
    tenantId: string | null | undefined;
    chunk: IngestChunkInput;
    vecLiteral: string | null;
    model: string | null;
  }) {
    const { docId, scope, industryCode, tenantId, chunk, vecLiteral, model } = args;
    if (tenantId && vecLiteral) {
      await this.prisma.$executeRaw`
        INSERT INTO knowledge.chunks (
          document_id, scope, industry_code, tenant_id, chunk_index,
          content, metric_hint, phrases, embedding, embedding_model
        ) VALUES (
          ${docId}::uuid,
          ${scope}::knowledge.knowledge_scope,
          ${industryCode},
          ${tenantId}::uuid,
          ${chunk.chunkIndex},
          ${chunk.content},
          ${chunk.metricHint ?? null},
          ${chunk.phrases ?? null},
          ${vecLiteral}::vector,
          ${model}
        )
      `;
      return;
    }
    if (tenantId && !vecLiteral) {
      await this.prisma.$executeRaw`
        INSERT INTO knowledge.chunks (
          document_id, scope, industry_code, tenant_id, chunk_index,
          content, metric_hint, phrases
        ) VALUES (
          ${docId}::uuid,
          ${scope}::knowledge.knowledge_scope,
          ${industryCode},
          ${tenantId}::uuid,
          ${chunk.chunkIndex},
          ${chunk.content},
          ${chunk.metricHint ?? null},
          ${chunk.phrases ?? null}
        )
      `;
      return;
    }
    if (vecLiteral) {
      await this.prisma.$executeRaw`
        INSERT INTO knowledge.chunks (
          document_id, scope, industry_code, tenant_id, chunk_index,
          content, metric_hint, phrases, embedding, embedding_model
        ) VALUES (
          ${docId}::uuid,
          ${scope}::knowledge.knowledge_scope,
          ${industryCode},
          NULL,
          ${chunk.chunkIndex},
          ${chunk.content},
          ${chunk.metricHint ?? null},
          ${chunk.phrases ?? null},
          ${vecLiteral}::vector,
          ${model}
        )
      `;
      return;
    }
    await this.prisma.$executeRaw`
      INSERT INTO knowledge.chunks (
        document_id, scope, industry_code, tenant_id, chunk_index,
        content, metric_hint, phrases
      ) VALUES (
        ${docId}::uuid,
        ${scope}::knowledge.knowledge_scope,
        ${industryCode},
        NULL,
        ${chunk.chunkIndex},
        ${chunk.content},
        ${chunk.metricHint ?? null},
        ${chunk.phrases ?? null}
      )
    `;
  }
}
