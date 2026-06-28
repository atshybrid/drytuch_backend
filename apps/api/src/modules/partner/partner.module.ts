import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { BusinessPartnerModule } from './business-partner/business-partner.module';
import { TerritoryModule } from './territory/territory.module';
import { RouteModule } from './route/route.module';
import { TagModule } from './tag/tag.module';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';

@Module({
  imports: [BusinessPartnerModule, TerritoryModule, RouteModule, TagModule],
  exports: [BusinessPartnerModule, TerritoryModule, RouteModule, TagModule],
})
export class PartnerModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(TenantContextMiddleware)
      .forRoutes('partners', 'territories', 'routes', 'partner-tags');
  }
}
