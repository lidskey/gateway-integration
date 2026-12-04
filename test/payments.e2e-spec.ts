import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, In } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Course } from '../src/courses/entities/course.entity.js';
import { GatewayClient } from '../src/gateway/gateway.client.js';
import { Transaction } from '../src/transactions/entities/transaction.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { Role } from '../src/users/enums/role.enum.js';
import { FakeGatewayClient } from './fake-gateway.js';

// Requer o MySQL rodando (docker compose up -d) e as migrations aplicadas.
// O gateway é substituído por um falso: nenhuma chamada sai para a internet.
describe('Pagamentos com o gateway (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let course: Course;
  let customerToken: string;
  let adminToken: string;
  const gateway = new FakeGatewayClient();
  const run = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = 'senha-forte-123';
  const userIds: number[] = [];

  const http = () => request(app.getHttpServer());

  const buy = (paymentMethod = 'pix') =>
    http()
      .post('/transactions')
      .auth(customerToken, { type: 'bearer' })
      .send({ courseId: course.id, paymentMethod });

  const act = (id: string, action: string, token = adminToken) =>
    http()
      .post(`/transactions/${id}/${action}`)
      .auth(token, { type: 'bearer' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GatewayClient)
      .useValue(gateway)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);

    course = await db.getRepository(Course).save({
      title: `Curso pagamentos ${run}`,
      priceCents: 19990,
    });

    const customer = await http()
      .post('/auth/register')
      .send({ name: 'Cliente', email: `cliente-${run}@e2e.test`, password })
      .expect(201);
    userIds.push(customer.body.user.id);
    customerToken = customer.body.accessToken;

    const adminEmail = `admin-pag-${run}@e2e.test`;
    const admin = await db.getRepository(User).save({
      name: 'Admin',
      email: adminEmail,
      passwordHash: await bcrypt.hash(password, 4),
      role: Role.ADMIN,
    });
    userIds.push(admin.id);
    const login = await http()
      .post('/auth/login')
      .send({ email: adminEmail, password })
      .expect(200);
    adminToken = login.body.accessToken;
  });

  afterAll(async () => {
    if (userIds.length) {
      await db.getRepository(Transaction).delete({ userId: In(userIds) });
      await db.getRepository(User).delete({ id: In(userIds) });
    }
    if (course) await db.getRepository(Course).delete({ id: course.id });
    await app.close();
  });

  it('compra com Pix fica pendente, com id do gateway e código Pix', async () => {
    const { body } = await buy('pix').expect(201);
    expect(body).toMatchObject({
      status: 'pending',
      amountCents: 19990,
      gatewayPaymentId: expect.stringMatching(/^payments_/),
      pixCode: expect.stringContaining('SIMULATED_PIX_'),
      failureReason: null,
    });
  });

  it('cartão também começa pendente', async () => {
    const { body } = await buy('credit_card').expect(201);
    expect(body.status).toBe('pending');
    expect(body.pixCode).toBeNull();
  });

  it('admin aprova e depois estorna; estornar de novo é 409', async () => {
    const { body: tx } = await buy().expect(201);

    const approved = await act(tx.id, 'approve').expect(200);
    expect(approved.body.status).toBe('paid');

    const refunded = await act(tx.id, 'refund').expect(200);
    expect(refunded.body.status).toBe('refunded');

    await act(tx.id, 'refund').expect(409);
  });

  it('admin cancela pendente; aprovar depois de cancelada é 409', async () => {
    const { body: tx } = await buy().expect(201);
    const canceled = await act(tx.id, 'cancel').expect(200);
    expect(canceled.body.status).toBe('canceled');
    await act(tx.id, 'approve').expect(409);
  });

  it('admin recusa pendente', async () => {
    const { body: tx } = await buy().expect(201);
    const declined = await act(tx.id, 'decline').expect(200);
    expect(declined.body.status).toBe('failed');
  });

  it('cliente não pode aprovar o próprio pagamento (403)', async () => {
    const { body: tx } = await buy().expect(201);
    await act(tx.id, 'approve', customerToken).expect(403);
  });

  it('gateway fora do ar: 502 e a transação fica registrada como failed', async () => {
    gateway.failNext = true;
    const res = await buy().expect(502);
    expect(res.body.transactionId).toEqual(expect.any(String));

    const { body } = await http()
      .get(`/transactions/${res.body.transactionId}`)
      .auth(customerToken, { type: 'bearer' })
      .expect(200);
    expect(body).toMatchObject({
      status: 'failed',
      gatewayPaymentId: null,
      failureReason: 'Gateway inacessível',
    });
  });

  it('ação em transação inexistente é 404', async () => {
    await act('00000000-0000-4000-8000-000000000000', 'approve').expect(404);
  });
});
