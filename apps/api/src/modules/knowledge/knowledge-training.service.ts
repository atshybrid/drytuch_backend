import { Injectable } from '@nestjs/common';
import { KnowledgeTrainingExampleStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

export type TrainingMessage = { role: string; content: string };

@Injectable()
export class KnowledgeTrainingService {
  constructor(private readonly prisma: PrismaService) {}

  async recordExample(input: {
    tenantId: string;
    industryCode: string;
    surface?: string;
    messages: TrainingMessage[];
    toolCalls?: unknown;
    sourceSessionId?: string;
    sourceUserId?: string;
    qualityScore?: number;
  }) {
    return this.prisma.knowledgeTrainingExample.create({
      data: {
        tenantId: input.tenantId,
        industryCode: input.industryCode,
        surface: input.surface ?? 'manufacturing_agent',
        messages: input.messages as Prisma.InputJsonValue,
        toolCalls: input.toolCalls
          ? (input.toolCalls as Prisma.InputJsonValue)
          : undefined,
        sourceSessionId: input.sourceSessionId,
        sourceUserId: input.sourceUserId,
        qualityScore: input.qualityScore,
        status: KnowledgeTrainingExampleStatus.DRAFT,
        anonymized: false,
      },
    });
  }

  async updateExampleStatus(
    id: string,
    tenantId: string,
    patch: {
      status?: KnowledgeTrainingExampleStatus;
      anonymized?: boolean;
      qualityScore?: number;
      notes?: string;
    },
  ) {
    const row = await this.prisma.knowledgeTrainingExample.findFirst({
      where: { id, tenantId },
    });
    if (!row) return null;
    return this.prisma.knowledgeTrainingExample.update({
      where: { id },
      data: patch,
    });
  }

  async exportApprovedJsonl(industryCode?: string): Promise<string> {
    const rows = await this.prisma.knowledgeTrainingExample.findMany({
      where: {
        status: KnowledgeTrainingExampleStatus.APPROVED_EXPORT,
        anonymized: true,
        ...(industryCode ? { industryCode } : {}),
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows
      .map((r) =>
        JSON.stringify({
          messages: r.messages,
          metadata: {
            industry: r.industryCode,
            surface: r.surface,
            quality: r.qualityScore,
          },
        }),
      )
      .join('\n');
  }
}
