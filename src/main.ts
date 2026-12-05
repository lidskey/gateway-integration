import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    // Corpo cru disponível em req.rawBody, para conferir a assinatura do webhook.
    rawBody: true,
    // LOG_FORMAT=json: uma linha JSON por log (para ferramentas de log);
    // sem a variável, texto colorido, mais legível no desenvolvimento.
    logger: new ConsoleLogger({ json: process.env.LOG_FORMAT === 'json' }),
  });
  configureApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('gateway-integration')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
