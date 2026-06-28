import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiClientService } from './ai-client.service';
import { AiContextService } from './ai-context.service';
import { AiMatcherService } from './ai-matcher.service';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';

@Module({
  controllers: [AiController],
  providers: [AiService, AiClientService, AiContextService, AiMatcherService],
  exports: [AiService],
})
export class AiModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('ai');
  }
}
