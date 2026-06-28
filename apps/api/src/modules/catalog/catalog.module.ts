import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { GlobalProductModule } from './global-product/global-product.module';
import { TenantProductModule } from './tenant-product/tenant-product.module';
import { TenantContextMiddleware } from '../../common/middleware/tenant-context.middleware';

@Module({
  imports: [GlobalProductModule, TenantProductModule],
  exports: [GlobalProductModule, TenantProductModule],
})
export class CatalogModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantContextMiddleware).forRoutes('tenant-catalog');
  }
}
