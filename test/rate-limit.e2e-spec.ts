import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { GatewayClient } from '../src/gateway/gateway.client.js';
import { FakeGatewayClient } from './fake-gateway.js';

// Limite baixo só neste arquivo (cada arquivo de teste roda isolado).
process.env.AUTH_RATE_LIMIT = '3';

describe('Limite de tentativas em /auth (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GatewayClient)
      .useValue(new FakeGatewayClient())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('bloqueia o login com 429 depois do limite por minuto', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ninguem@e2e.test', password: 'senha-errada-1' });

    for (let i = 0; i < 3; i++) await attempt().expect(401);

    const blocked = await attempt().expect(429);
    expect(blocked.body.message).toBe(
      'Muitas tentativas; aguarde um minuto e tente de novo',
    );
  });

  it('não limita as outras rotas', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer()).get('/health').expect(200);
    }
  });
});
