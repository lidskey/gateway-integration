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
import { signWebhook } from '../src/gateway/webhook-signature.js';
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

  /** Envia o webhook como o gateway: corpo JSON assinado com o segredo. */
  const webhook = (body: object, secret = process.env.WEBHOOK_SECRET ?? '') => {
    const raw = JSON.stringify(body);
    return http()
      .post('/webhooks/gateway')
      .set('Content-Type', 'application/json')
      .set('x-gateway-signature', signWebhook(secret, raw))
      .send(raw);
  };

  const getTx = (id: string) =>
    http().get(`/transactions/${id}`).auth(customerToken, { type: 'bearer' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GatewayClient)
      .useValue(gateway)
      .compile();
    app = moduleRef.createNestApplication({ rawBody: true });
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

  it('webhook approved: pending vira paid, e o aviso repetido não muda nada', async () => {
    const { body: tx } = await buy().expect(201);

    const first = await webhook({
      paymentId: tx.gatewayPaymentId,
      status: 'approved',
    }).expect(200);
    expect(first.body).toEqual({
      transactionId: tx.id,
      status: 'paid',
      changed: true,
    });
    expect((await getTx(tx.id).expect(200)).body.status).toBe('paid');

    const again = await webhook({
      paymentId: tx.gatewayPaymentId,
      status: 'approved',
    }).expect(200);
    expect(again.body).toMatchObject({ status: 'paid', changed: false });
  });

  it('webhook declined: pending vira failed', async () => {
    const { body: tx } = await buy().expect(201);
    const { body } = await webhook({
      paymentId: tx.gatewayPaymentId,
      status: 'declined',
    }).expect(200);
    expect(body.status).toBe('failed');
  });

  it('webhook com assinatura inválida ou ausente é 401 e nada muda', async () => {
    const { body: tx } = await buy().expect(201);
    const payload = { paymentId: tx.gatewayPaymentId, status: 'approved' };

    await webhook(payload, 'segredo-errado').expect(401);
    await http().post('/webhooks/gateway').send(payload).expect(401);
    expect((await getTx(tx.id).expect(200)).body.status).toBe('pending');
  });

  it('webhook de pagamento desconhecido é 404; status inválido é 400', async () => {
    await webhook({
      paymentId: 'payments_naoexiste',
      status: 'approved',
    }).expect(404);
    await webhook({ paymentId: 'payments_1', status: 'refunded' }).expect(400);
  });

  it('webhook approved depois de paga, admin estorna; estornar de novo é 409', async () => {
    const { body: tx } = await buy().expect(201);
    await webhook({
      paymentId: tx.gatewayPaymentId,
      status: 'approved',
    }).expect(200);

    const refunded = await act(tx.id, 'refund').expect(200);
    expect(refunded.body.status).toBe('refunded');
    await act(tx.id, 'refund').expect(409);
  });

  it('admin cancela pendente; webhook approved depois é 409', async () => {
    const { body: tx } = await buy().expect(201);
    const canceled = await act(tx.id, 'cancel').expect(200);
    expect(canceled.body.status).toBe('canceled');
    await webhook({
      paymentId: tx.gatewayPaymentId,
      status: 'approved',
    }).expect(409);
  });

  it('rotas de aprovar e recusar do admin não existem mais (404)', async () => {
    const { body: tx } = await buy().expect(201);
    await act(tx.id, 'approve').expect(404);
    await act(tx.id, 'decline').expect(404);
  });

  it('cliente não pode cancelar nem estornar (403)', async () => {
    const { body: tx } = await buy().expect(201);
    await act(tx.id, 'cancel', customerToken).expect(403);
  });

  it('Idempotency-Key: repetir a compra devolve a mesma transação (200), sem novo pagamento', async () => {
    const key = `compra-${run}`;
    const first = await buy().set('Idempotency-Key', key).expect(201);
    expect(first.headers['idempotent-replayed']).toBeUndefined();

    const again = await buy().set('Idempotency-Key', key).expect(200);
    expect(again.headers['idempotent-replayed']).toBe('true');
    expect(again.body.id).toBe(first.body.id);
    expect(again.body.gatewayPaymentId).toBe(first.body.gatewayPaymentId);

    const count = await db
      .getRepository(Transaction)
      .countBy({ idempotencyKey: key });
    expect(count).toBe(1);
  });

  it('Idempotency-Key usada em outra compra é 422; formato inválido é 400', async () => {
    const key = `outra-${run}`;
    await buy('pix').set('Idempotency-Key', key).expect(201);
    await buy('boleto').set('Idempotency-Key', key).expect(422);
    await buy().set('Idempotency-Key', 'chave com espaço').expect(400);
  });

  it('auditoria: admin vê estorno e webhook recusado; cliente não acessa (403)', async () => {
    const { body: tx } = await buy().expect(201);
    await webhook({
      paymentId: tx.gatewayPaymentId,
      status: 'approved',
    }).expect(200);
    await act(tx.id, 'refund').expect(200);
    await webhook(
      { paymentId: tx.gatewayPaymentId, status: 'approved' },
      'segredo-errado',
    ).expect(401);

    const logs = await http()
      .get('/audit-logs?limit=100')
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    const all = logs.body.data as {
      action: string;
      resourceId: string | null;
    }[];
    expect(
      all.filter((log) => log.resourceId === tx.id).map((log) => log.action),
    ).toEqual(['TRANSACTION_REFUNDED', 'WEBHOOK_APPLIED']);
    expect(all.map((log) => log.action)).toContain('WEBHOOK_REJECTED');

    const filtered = await http()
      .get('/audit-logs?action=LOGIN_SUCCESS&limit=1')
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(filtered.body.data[0].action).toBe('LOGIN_SUCCESS');
    expect(filtered.body.nextBeforeId).toEqual(expect.any(String));

    await http()
      .get('/audit-logs')
      .auth(customerToken, { type: 'bearer' })
      .expect(403);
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
    await act('00000000-0000-4000-8000-000000000000', 'cancel').expect(404);
  });
});
