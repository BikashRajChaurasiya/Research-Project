import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // ── CORS enable (frontend 3004 → backend 3005) ──
  app.enableCors({
    origin: ['http://localhost:3004', 'http://localhost:3000'],
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // ── Port 3005 ma listen ──
  await app.listen(process.env.PORT ?? 3005);
}
bootstrap();