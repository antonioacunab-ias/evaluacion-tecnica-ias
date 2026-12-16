import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RequestLoggingMiddleware } from './common/request-logging.middleware';
import { validateEnv } from './config/env.schema';
import { CryptoModule } from './infrastructure/crypto/crypto.module';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { AsesorasModule } from './modules/asesoras/asesoras.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // En pruebas las variables vienen de .env.test (las carga Jest).
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
    }),
    PrismaModule,
    CryptoModule,
    AsesorasModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLoggingMiddleware).forRoutes('*path');
  }
}
