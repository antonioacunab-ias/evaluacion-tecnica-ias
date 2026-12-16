import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import { DataProtection } from '../../src/infrastructure/crypto/data-protection';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { sembrarDatosIniciales } from '../../src/scripts/seed';

export interface TestApp {
  app: INestApplication;
  http: () => ReturnType<typeof request>;
  prisma: PrismaService;
  protection: DataProtection;
}

/** La misma configuración que main.ts: lo que se prueba es lo que se ejecuta. */
export async function createTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app);
  await app.init();
  return {
    app,
    http: () => request(app.getHttpServer() as App),
    prisma: app.get(PrismaService),
    protection: app.get(DataProtection),
  };
}

/** Cada prueba empieza con la semilla del enunciado y nada más. */
export async function reiniciarDatos(t: TestApp): Promise<void> {
  await t.prisma.$executeRawUnsafe('TRUNCATE TABLE "asesoras", "zonas", "claves_idempotencia"');
  await sembrarDatosIniciales(t.prisma, t.protection);
}
