import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeEmbeddingService } from './knowledge-embedding.service';
import { KnowledgeIngestService } from './knowledge-ingest.service';
import { KnowledgeRetrievalService } from './knowledge-retrieval.service';
import { KnowledgeTrainingService } from './knowledge-training.service';

@Module({
  controllers: [KnowledgeController],
  providers: [
    KnowledgeEmbeddingService,
    KnowledgeIngestService,
    KnowledgeRetrievalService,
    KnowledgeTrainingService,
  ],
  exports: [KnowledgeRetrievalService, KnowledgeIngestService, KnowledgeTrainingService],
})
export class KnowledgeModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('knowledge');
  }
}
