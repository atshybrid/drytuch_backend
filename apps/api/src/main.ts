import { Logger } from '@nestjs/common';
import { assertRequiredSecrets } from './common/config/secrets.util';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { join } from 'path';
import { loadRootEnv } from './load-env';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { buildSwaggerDocument } from './swagger/swagger.config';

loadRootEnv();

/** DryTuch D2C — excluded from /api/v1 global prefix */
const STOREFRONT_PATHS = ['api', 'api/(.*)'];
const WEBHOOK_EXCLUDE = [
  { path: 'webhooks/cashfree', method: RequestMethod.ALL },
  { path: 'webhooks/razorpay', method: RequestMethod.ALL },
  { path: 'webhooks/whatsapp', method: RequestMethod.ALL },
];

async function bootstrap() {
  // Fail fast with a clear message before any module (JwtStrategy, signers) starts.
  assertRequiredSecrets(new Logger('Secrets'));
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
    rawBody: true,
  });

  const configService = app.get(ConfigService);
  const port = Number(process.env.PORT || configService.get<number>('PORT', 3000));
  const apiPrefix = configService.get<string>('API_PREFIX', 'api/v1');

  // Voice billing sends ~5s audio as base64 JSON — default 100kb limit causes 500 errors
  app.useBodyParser('json', { limit: '15mb' });
  app.useBodyParser('urlencoded', { limit: '15mb', extended: true });

  const uploadRoot =
    configService.get<string>('STORE_UPLOAD_DIR') ||
    join(process.cwd(), 'uploads');
  app.useStaticAssets(uploadRoot, {
    prefix: '/uploads',
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });

  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      ...STOREFRONT_PATHS.map((path) => ({ path, method: RequestMethod.ALL })),
      ...WEBHOOK_EXCLUDE,
    ],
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

  const corsRaw = configService.get<string>('CORS_ORIGIN', '*')?.trim() || '*';
  const corsList =
    corsRaw === '*'
      ? true
      : corsRaw.split(',').map((s) => s.trim()).filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || corsList === true) {
        callback(null, true);
        return;
      }
      if (corsList.includes(origin)) {
        callback(null, true);
        return;
      }
      try {
        const host = new URL(origin).hostname.toLowerCase();
        if (
          host === 'gumasta.amoghnya.in' ||
          host.endsWith('.gumasta.amoghnya.in') ||
          host.endsWith('.amoghnya.in') ||
          host === 'nishcrafts.in' ||
          host.endsWith('.nishcrafts.in') ||
          host === 'drytuch.com' ||
          host.endsWith('.drytuch.com') ||
          host === 'amragrofoods.com' ||
          host.endsWith('.amragrofoods.com')
        ) {
          callback(null, true);
          return;
        }
      } catch {
        // ignore invalid Origin
      }
      callback(null, false);
    },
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
  console.log(`🛒 Ecommerce Store: http://localhost:${port}/api/products`);
  console.log(`   Config: http://localhost:${port}/api/store/config`);
  console.log(`   Admin:  http://localhost:${port}/api/admin/dashboard`);
  console.log(`📚 Swagger: http://localhost:${port}/swagger`);
  console.log(
    '   Store: /api/store/config, /api/products, /api/orders, /api/payments/razorpay/*, /api/admin/*',
  );
  console.log('   Razorpay webhook: /webhooks/razorpay');
  console.log('   WhatsApp webhook: /webhooks/whatsapp');
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
// rebuild Mon Jul 13 18:32:27 IST 2026

