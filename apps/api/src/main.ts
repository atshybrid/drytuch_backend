import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { buildSwaggerDocument } from './swagger/swagger.config';

/** DryTuch D2C — excluded from /api/v1 global prefix */
const STOREFRONT_PATHS = ['api', 'api/(.*)'];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  const apiPrefix = configService.get<string>('API_PREFIX', 'api/v1');

  app.setGlobalPrefix(apiPrefix, {
    exclude: STOREFRONT_PATHS.map((path) => ({ path, method: RequestMethod.ALL })),
  });
  app.enableVersioning({ type: VersioningType.URI });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor());

  app.enableCors({
    origin: configService.get<string>('CORS_ORIGIN', '*'),
    credentials: true,
  });

  const swaggerConfig = buildSwaggerDocument();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('swagger', app, document, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: 'Gumasta AI ERP — API Docs',
  });

  try {
    await app.listen(port);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EADDRINUSE') {
      console.error(
        `\n❌ Port ${port} is already in use.\n` +
          `   Stop the other process: lsof -ti:${port} | xargs kill -9\n` +
          `   Then run: npm run dev\n`,
      );
      process.exit(1);
    }
    throw err;
  }

  console.log(`🚀 Gumasta API: http://localhost:${port}/${apiPrefix}`);
  console.log(`🛒 DryTuch Store: http://localhost:${port}/api/products`);
  console.log(`   (or via v1 base) http://localhost:${port}/${apiPrefix}/store/products`);
  console.log(`📚 Swagger: http://localhost:${port}/swagger`);
  console.log('   Store routes: /api/products, /api/categories, /api/orders, /api/payments/razorpay/*, /api/admin/*');
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
