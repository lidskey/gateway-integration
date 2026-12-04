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
// Cada execução usa e-mails únicos e apaga o que criou no final.
describe('Autenticação e acesso (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let course: Course;
  const run = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = (name: string) => `${name}-${run}@e2e.test`;
  const password = 'senha-forte-123';
  const userIds: number[] = [];

  const http = () => request(app.getHttpServer());

  async function registerAndLogin(name: string) {
    const registered = await http()
      .post('/auth/register')
      .send({ name, email: email(name), password })
      .expect(201);
    userIds.push(registered.body.user.id);
    const login = await http()
      .post('/auth/login')
      .send({ email: email(name), password })
      .expect(200);
    return {
      id: registered.body.user.id as number,
      token: login.body.accessToken as string,
    };
  }

  const buy = (token: string) =>
    http()
      .post('/transactions')
      .auth(token, { type: 'bearer' })
      .send({ courseId: course.id, paymentMethod: 'pix' })
      .expect(201);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GatewayClient)
      .useValue(new FakeGatewayClient())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    db = app.get(DataSource);
    course = await db.getRepository(Course).save({
      title: `Curso e2e ${run}`,
      priceCents: 4990,
    });
  });

  afterAll(async () => {
    if (userIds.length) {
      await db.getRepository(Transaction).delete({ userId: In(userIds) });
      await db.getRepository(User).delete({ id: In(userIds) });
    }
    if (course) await db.getRepository(Course).delete({ id: course.id });
    await app.close();
  });

  it('registro com role ADMIN no body cria CUSTOMER', async () => {
    const res = await http()
      .post('/auth/register')
      .send({
        name: 'Mallory',
        email: email('mallory'),
        password,
        role: 'ADMIN',
      })
      .expect(201);
    userIds.push(res.body.user.id);

    expect(res.body.user.role).toBe(Role.CUSTOMER);
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('password');
  });

  it('o token devolvido no registro já permite comprar', async () => {
    const res = await http()
      .post('/auth/register')
      .send({ name: 'Iris', email: email('iris'), password })
      .expect(201);
    userIds.push(res.body.user.id);
    expect(res.body.tokenType).toBe('Bearer');

    const { body } = await buy(res.body.accessToken);
    expect(body.userId).toBe(res.body.user.id);
  });

  it('login com senha errada responde 401 com mensagem genérica', async () => {
    await registerAndLogin('carol');
    const wrong = await http()
      .post('/auth/login')
      .send({ email: email('carol'), password: 'senha-errada-000' })
      .expect(401);
    const unknown = await http()
      .post('/auth/login')
      .send({ email: email('ninguem'), password })
      .expect(401);
    expect(wrong.body.message).toBe('E-mail ou senha inválidos');
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('rota protegida sem token responde 401', async () => {
    await http().get('/transactions').expect(401);
    await http()
      .get('/transactions')
      .auth('token-invalido', { type: 'bearer' })
      .expect(401);
  });

  it('cliente A tentando ver transação do cliente B recebe 404', async () => {
    const a = await registerAndLogin('ana');
    const b = await registerAndLogin('bruno');
    const { body: txB } = await buy(b.token);

    await http()
      .get(`/transactions/${txB.id}`)
      .auth(a.token, { type: 'bearer' })
      .expect(404);
    await http()
      .get(`/transactions/${txB.id}`)
      .auth(b.token, { type: 'bearer' })
      .expect(200);

    // A listagem de A também não traz a transação de B.
    const list = await http()
      .get('/transactions')
      .auth(a.token, { type: 'bearer' })
      .expect(200);
    expect(list.body.data).toEqual([]);
  });

  it('transação é criada para o dono do token, não para o userId do body', async () => {
    const a = await registerAndLogin('dani');
    const b = await registerAndLogin('edu');
    await http()
      .post('/transactions')
      .auth(a.token, { type: 'bearer' })
      .send({ userId: b.id, courseId: course.id, paymentMethod: 'pix' })
      .expect(400); // userId não faz mais parte do contrato
    const { body } = await buy(a.token);
    expect(body.userId).toBe(a.id);
  });

  it('CUSTOMER acessando rota de admin recebe 403', async () => {
    const a = await registerAndLogin('fabi');
    await http().get('/users').auth(a.token, { type: 'bearer' }).expect(403);
    await http()
      .post('/courses')
      .auth(a.token, { type: 'bearer' })
      .send({ title: 'Hack', priceCents: 1 })
      .expect(403);
  });

  it('ADMIN lista transações de todos os clientes', async () => {
    const adminEmail = email('admin');
    const admin = await db.getRepository(User).save({
      name: 'Admin e2e',
      email: adminEmail,
      passwordHash: await bcrypt.hash(password, 4),
      role: Role.ADMIN,
    });
    userIds.push(admin.id);
    const { body: login } = await http()
      .post('/auth/login')
      .send({ email: adminEmail, password })
      .expect(200);

    const a = await registerAndLogin('gabi');
    const b = await registerAndLogin('hugo');
    const { body: txA } = await buy(a.token);
    const { body: txB } = await buy(b.token);

    const all = await http()
      .get('/transactions?limit=100')
      .auth(login.accessToken, { type: 'bearer' })
      .expect(200);
    const ids = all.body.data.map((t: { id: string }) => t.id);
    expect(ids).toEqual(expect.arrayContaining([txA.id, txB.id]));

    // E pode filtrar por cliente.
    const onlyA = await http()
      .get(`/transactions?userId=${a.id}`)
      .auth(login.accessToken, { type: 'bearer' })
      .expect(200);
    expect(onlyA.body.data.map((t: { id: string }) => t.id)).toEqual([txA.id]);
  });
});
