import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

describe('Aplicación (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: ['error'] });
    configureApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('responde los errores con el formato común del contrato y x-request-id', async () => {
    const res = await request(app.getHttpServer() as App)
      .get('/api/no-existe')
      .expect(404);
    expect(res.body).toEqual({ error: 'NO_ENCONTRADO', mensaje: expect.any(String), campos: [] });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
