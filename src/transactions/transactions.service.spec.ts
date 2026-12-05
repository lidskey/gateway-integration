import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service.js';
import { QueryFailedError } from 'typeorm';
import { CoursesService } from '../courses/courses.service.js';
import { Course } from '../courses/entities/course.entity.js';
import { GatewayClient, GatewayError } from '../gateway/gateway.client.js';
import { PaymentSimulator } from '../gateway/payment-simulator.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { UsersService } from '../users/users.service.js';
import { Transaction } from './entities/transaction.entity.js';
import { PaymentMethod } from './enums/payment-method.enum.js';
import { TransactionStatus } from './enums/transaction-status.enum.js';
import { decodeCursor } from './transactions.cursor.js';
import { TransactionsRepository } from './transactions.repository.js';
import { TransactionsService } from './transactions.service.js';

const course = (overrides: Partial<Course> = {}): Course =>
  ({
    id: 7,
    title: 'NestJS do zero',
    description: null,
    priceCents: 19990,
    currency: 'BRL',
    active: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as Course;

const admin = { id: 1, role: Role.ADMIN } as User;
const customer = { id: 3, role: Role.CUSTOMER } as User;

const tx = (id: string, createdAt: string): Transaction =>
  ({ id, createdAt: new Date(createdAt) }) as Transaction;

describe('TransactionsService', () => {
  let service: TransactionsService;
  const repo = {
    insert: vi.fn(),
    findById: vi.fn(),
    findByGatewayPaymentId: vi.fn(),
    findByIdempotencyKey: vi.fn(),
    findPage: vi.fn(),
    updateIfStatus: vi.fn(),
  };
  const gateway = { createPayment: vi.fn(), runAction: vi.fn() };
  const simulator = { schedule: vi.fn() };
  const audit = { record: vi.fn() };
  const users = { findOne: vi.fn() };
  const courses = { findOne: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    users.findOne.mockResolvedValue({ id: 3 });
    courses.findOne.mockResolvedValue(course());
    repo.insert.mockImplementation((data) =>
      Promise.resolve({ id: 'tx-1', ...data }),
    );
    repo.updateIfStatus.mockResolvedValue(true);
    gateway.createPayment.mockResolvedValue({
      id: 'payments_1',
      status: 'pending',
      pix_code: 'PIX-CODE',
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: TransactionsRepository, useValue: repo },
        { provide: UsersService, useValue: users },
        { provide: CoursesService, useValue: courses },
        { provide: GatewayClient, useValue: gateway },
        { provide: PaymentSimulator, useValue: simulator },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();
    service = moduleRef.get(TransactionsService);
  });

  describe('create', () => {
    it('cobra o preço do curso e cria como pendente', async () => {
      await service.create({
        userId: 3,
        courseId: 7,
        paymentMethod: PaymentMethod.PIX,
      });

      expect(repo.insert).toHaveBeenCalledWith({
        userId: 3,
        courseId: 7,
        amountCents: 19990,
        currency: 'BRL',
        status: TransactionStatus.PENDING,
        paymentMethod: PaymentMethod.PIX,
        installments: 1,
        idempotencyKey: null,
      });
    });

    it('recusa curso inativo', async () => {
      courses.findOne.mockResolvedValue(course({ active: false }));
      await expect(
        service.create({
          userId: 3,
          courseId: 7,
          paymentMethod: PaymentMethod.PIX,
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(repo.insert).not.toHaveBeenCalled();
    });

    it('permite parcelar apenas no cartão de crédito', async () => {
      await expect(
        service.create({
          userId: 3,
          courseId: 7,
          paymentMethod: PaymentMethod.BOLETO,
          installments: 3,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await service.create({
        userId: 3,
        courseId: 7,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        installments: 3,
      });
      expect(repo.insert).toHaveBeenCalledWith(
        expect.objectContaining({ installments: 3 }),
      );
    });

    it('propaga 404 de usuário inexistente', async () => {
      users.findOne.mockRejectedValue(new NotFoundException());
      await expect(
        service.create({
          userId: 99,
          courseId: 7,
          paymentMethod: PaymentMethod.PIX,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('create com o gateway', () => {
    const input = { userId: 3, courseId: 7, paymentMethod: PaymentMethod.PIX };

    it('envia o pagamento com a referência da transação e grava o resultado', async () => {
      const tx = await service.create(input);

      expect(gateway.createPayment).toHaveBeenCalledWith({
        amountCents: 19990,
        currency: 'BRL',
        method: 'pix',
        reference: 'tx-1',
      });
      expect(repo.updateIfStatus).toHaveBeenCalledWith(
        'tx-1',
        [TransactionStatus.PENDING],
        {
          status: TransactionStatus.PENDING,
          gatewayPaymentId: 'payments_1',
          pixCode: 'PIX-CODE',
        },
      );
      expect(tx).toMatchObject({
        gatewayPaymentId: 'payments_1',
        pixCode: 'PIX-CODE',
      });
    });

    it.each([
      ['approved', TransactionStatus.PAID],
      ['declined', TransactionStatus.FAILED],
      ['failed', TransactionStatus.FAILED],
      ['pending', TransactionStatus.PENDING],
    ])('status %s do gateway vira %s', async (gatewayStatus, expected) => {
      gateway.createPayment.mockResolvedValue({
        id: 'payments_1',
        status: gatewayStatus,
      });
      const tx = await service.create(input);
      expect(tx.status).toBe(expected);
    });

    it('pagamento pendente: agenda a confirmação automática', async () => {
      await service.create(input);
      expect(simulator.schedule).toHaveBeenCalledWith('payments_1');
    });

    it('pagamento já decidido pelo gateway: não agenda confirmação', async () => {
      gateway.createPayment.mockResolvedValue({
        id: 'payments_1',
        status: 'approved',
      });
      await service.create(input);
      expect(simulator.schedule).not.toHaveBeenCalled();
    });

    it('gateway fora do ar: grava FAILED com o motivo e responde 502', async () => {
      gateway.createPayment.mockRejectedValue(
        new GatewayError('Gateway não respondeu a tempo'),
      );

      await expect(service.create(input)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
      expect(repo.insert).toHaveBeenCalled();
      expect(simulator.schedule).not.toHaveBeenCalled();
      expect(repo.updateIfStatus).toHaveBeenCalledWith(
        'tx-1',
        [TransactionStatus.PENDING],
        {
          status: TransactionStatus.FAILED,
          failureReason: 'Gateway não respondeu a tempo',
        },
      );
    });

    it('erro que não é do gateway é propagado como está', async () => {
      gateway.createPayment.mockRejectedValue(new Error('bug'));
      await expect(service.create(input)).rejects.toThrow('bug');
      expect(repo.updateIfStatus).not.toHaveBeenCalled();
    });
  });

  describe('runPaymentAction', () => {
    const stored = (
      status: TransactionStatus,
      gatewayPaymentId = 'payments_1',
    ) => ({ id: 't-1', status, gatewayPaymentId }) as Transaction;

    it('cancela transação pendente', async () => {
      repo.findById.mockResolvedValue(stored(TransactionStatus.PENDING));
      gateway.runAction.mockResolvedValue({
        id: 'payments_1',
        status: 'cancelled',
      });

      const tx = await service.runPaymentAction('t-1', 'cancel');

      expect(gateway.runAction).toHaveBeenCalledWith('payments_1', 'cancel');
      expect(repo.updateIfStatus).toHaveBeenCalledWith(
        't-1',
        [TransactionStatus.PENDING],
        { status: TransactionStatus.CANCELED },
      );
      expect(tx.status).toBe(TransactionStatus.CANCELED);
    });

    it('estorna transação paga e registra na auditoria quem estornou', async () => {
      repo.findById.mockResolvedValue(stored(TransactionStatus.PAID));
      gateway.runAction.mockResolvedValue({
        id: 'payments_1',
        status: 'refunded',
      });
      const tx = await service.runPaymentAction('t-1', 'refund', admin, '::1');
      expect(tx.status).toBe(TransactionStatus.REFUNDED);
      expect(audit.record).toHaveBeenCalledWith({
        action: 'TRANSACTION_REFUNDED',
        actor: admin,
        resourceType: 'transaction',
        resourceId: 't-1',
        ip: '::1',
        metadata: { paymentId: 'payments_1', from: 'paid', to: 'refunded' },
      });
    });

    it.each([
      ['refund', TransactionStatus.PENDING],
      ['refund', TransactionStatus.CANCELED],
      ['cancel', TransactionStatus.PAID],
      ['cancel', TransactionStatus.FAILED],
    ] as const)(
      'recusa %s em transação %s sem chamar o gateway',
      async (action, status) => {
        repo.findById.mockResolvedValue(stored(status));
        await expect(
          service.runPaymentAction('t-1', action),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(gateway.runAction).not.toHaveBeenCalled();
      },
    );

    it('404 para transação inexistente', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(
        service.runPaymentAction('t-1', 'cancel'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('502 e nada alterado quando o gateway falha', async () => {
      repo.findById.mockResolvedValue(stored(TransactionStatus.PENDING));
      gateway.runAction.mockRejectedValue(
        new GatewayError('Gateway inacessível'),
      );
      await expect(
        service.runPaymentAction('t-1', 'cancel'),
      ).rejects.toBeInstanceOf(BadGatewayException);
      expect(repo.updateIfStatus).not.toHaveBeenCalled();
    });

    it('502 quando o gateway devolve status inesperado', async () => {
      repo.findById.mockResolvedValue(stored(TransactionStatus.PENDING));
      gateway.runAction.mockResolvedValue({
        id: 'payments_1',
        status: 'declined',
      });
      await expect(
        service.runPaymentAction('t-1', 'cancel'),
      ).rejects.toBeInstanceOf(BadGatewayException);
      expect(repo.updateIfStatus).not.toHaveBeenCalled();
    });

    it('409 se o status mudou durante a operação', async () => {
      repo.findById.mockResolvedValue(stored(TransactionStatus.PENDING));
      gateway.runAction.mockResolvedValue({
        id: 'payments_1',
        status: 'cancelled',
      });
      repo.updateIfStatus.mockResolvedValue(false);
      await expect(
        service.runPaymentAction('t-1', 'cancel'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    describe('purchase com Idempotency-Key', () => {
      const input = {
        userId: 3,
        courseId: 7,
        paymentMethod: PaymentMethod.PIX,
        idempotencyKey: 'chave-1',
      };
      const original = (overrides: Partial<Transaction> = {}) =>
        ({
          id: 'tx-orig',
          userId: 3,
          courseId: 7,
          paymentMethod: PaymentMethod.PIX,
          installments: 1,
          status: TransactionStatus.PENDING,
          gatewayPaymentId: 'payments_orig',
          failureReason: null,
          ...overrides,
        }) as Transaction;

      it('primeira vez: cria a compra e grava a chave', async () => {
        repo.findByIdempotencyKey.mockResolvedValue(null);
        const { replayed } = await service.purchase(input);
        expect(replayed).toBe(false);
        expect(repo.insert).toHaveBeenCalledWith(
          expect.objectContaining({ idempotencyKey: 'chave-1' }),
        );
      });

      it('chave repetida: devolve a original sem chamar o gateway', async () => {
        repo.findByIdempotencyKey.mockResolvedValue(original());
        const { transaction, replayed } = await service.purchase(input);
        expect(replayed).toBe(true);
        expect(transaction.id).toBe('tx-orig');
        expect(repo.insert).not.toHaveBeenCalled();
        expect(gateway.createPayment).not.toHaveBeenCalled();
      });

      it('chave repetida com outra compra: 422', async () => {
        repo.findByIdempotencyKey.mockResolvedValue(
          original({ paymentMethod: PaymentMethod.BOLETO }),
        );
        await expect(service.purchase(input)).rejects.toBeInstanceOf(
          UnprocessableEntityException,
        );
      });

      it('original ainda sem resposta do gateway: 409', async () => {
        repo.findByIdempotencyKey.mockResolvedValue(
          original({ gatewayPaymentId: null }),
        );
        await expect(service.purchase(input)).rejects.toBeInstanceOf(
          ConflictException,
        );
      });

      it('original que falhou no gateway é devolvida como está', async () => {
        repo.findByIdempotencyKey.mockResolvedValue(
          original({
            status: TransactionStatus.FAILED,
            gatewayPaymentId: null,
            failureReason: 'Gateway inacessível',
          }),
        );
        const { transaction, replayed } = await service.purchase(input);
        expect(replayed).toBe(true);
        expect(transaction.status).toBe(TransactionStatus.FAILED);
      });

      it('pedidos simultâneos: quem perde no índice único recebe a original', async () => {
        const duplicate = Object.assign(
          new QueryFailedError('', [], new Error()),
          {
            driverError: { code: 'ER_DUP_ENTRY' },
          },
        );
        repo.findByIdempotencyKey
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(original({ status: TransactionStatus.PAID }));
        repo.insert.mockRejectedValue(duplicate);

        const { transaction, replayed } = await service.purchase(input);

        expect(replayed).toBe(true);
        expect(transaction.id).toBe('tx-orig');
        expect(gateway.createPayment).not.toHaveBeenCalled();
      });
    });

    describe('applyWebhook', () => {
      const stored = (status: TransactionStatus) =>
        ({ id: 't-1', status, gatewayPaymentId: 'payments_1' }) as Transaction;

      it.each([
        ['approved', TransactionStatus.PAID],
        ['declined', TransactionStatus.FAILED],
      ] as const)('aviso %s muda pending para %s', async (status, expected) => {
        repo.findByGatewayPaymentId.mockResolvedValue(
          stored(TransactionStatus.PENDING),
        );

        const result = await service.applyWebhook('payments_1', status);

        expect(repo.updateIfStatus).toHaveBeenCalledWith(
          't-1',
          [TransactionStatus.PENDING],
          { status: expected },
        );
        expect(result).toMatchObject({
          changed: true,
          transaction: { status: expected },
        });
        expect(audit.record).toHaveBeenCalledWith(
          expect.objectContaining({
            action: 'WEBHOOK_APPLIED',
            resourceId: 't-1',
          }),
        );
      });

      it('aviso repetido não altera nada (idempotência)', async () => {
        repo.findByGatewayPaymentId.mockResolvedValue(
          stored(TransactionStatus.PAID),
        );
        const result = await service.applyWebhook('payments_1', 'approved');
        expect(result.changed).toBe(false);
        expect(repo.updateIfStatus).not.toHaveBeenCalled();
      });

      it('aviso simultâneo com o mesmo status também não é erro', async () => {
        repo.findByGatewayPaymentId.mockResolvedValue(
          stored(TransactionStatus.PENDING),
        );
        repo.updateIfStatus.mockResolvedValue(false);
        repo.findById.mockResolvedValue(stored(TransactionStatus.PAID));
        const result = await service.applyWebhook('payments_1', 'approved');
        expect(result.changed).toBe(false);
      });

      it('409 para transação que já saiu de pending com outro status', async () => {
        repo.findByGatewayPaymentId.mockResolvedValue(
          stored(TransactionStatus.CANCELED),
        );
        repo.updateIfStatus.mockResolvedValue(false);
        repo.findById.mockResolvedValue(stored(TransactionStatus.CANCELED));
        await expect(
          service.applyWebhook('payments_1', 'approved'),
        ).rejects.toBeInstanceOf(ConflictException);
      });

      it('404 para pagamento desconhecido', async () => {
        repo.findByGatewayPaymentId.mockResolvedValue(null);
        await expect(
          service.applyWebhook('payments_x', 'approved'),
        ).rejects.toBeInstanceOf(NotFoundException);
      });
    });
  });

  describe('findPage', () => {
    it('devolve nextCursor quando há mais itens', async () => {
      repo.findPage.mockResolvedValue([
        tx('c', '2026-12-03T10:00:03.000Z'),
        tx('b', '2026-12-03T10:00:02.000Z'),
        tx('a', '2026-12-03T10:00:01.000Z'),
      ]);

      const page = await service.findPage({ limit: 2 }, admin);

      expect(repo.findPage).toHaveBeenCalledWith({}, 3, undefined);
      expect(page.items.map((t) => t.id)).toEqual(['c', 'b']);
      expect(decodeCursor(page.nextCursor!)).toEqual({
        id: 'b',
        createdAt: new Date('2026-12-03T10:00:02.000Z'),
      });
    });

    it('nextCursor é null na última página', async () => {
      repo.findPage.mockResolvedValue([tx('a', '2026-12-03T10:00:01.000Z')]);
      const page = await service.findPage({ limit: 2 }, admin);
      expect(page.nextCursor).toBeNull();
    });

    it('recusa cursor inválido', async () => {
      await expect(
        service.findPage({ limit: 2, cursor: 'lixo' }, admin),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('CUSTOMER lista só as próprias, mesmo pedindo outro userId', async () => {
      repo.findPage.mockResolvedValue([]);
      await service.findPage({ limit: 2, userId: 99 }, customer);
      expect(repo.findPage).toHaveBeenCalledWith({ userId: 3 }, 3, undefined);
    });

    it('ADMIN pode filtrar por qualquer userId', async () => {
      repo.findPage.mockResolvedValue([]);
      await service.findPage({ limit: 2, userId: 99 }, admin);
      expect(repo.findPage).toHaveBeenCalledWith({ userId: 99 }, 3, undefined);
    });
  });

  describe('findOne', () => {
    it('CUSTOMER busca filtrando pelo dono e recebe 404 se não for dele', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.findOne('t-1', customer)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repo.findById).toHaveBeenCalledWith('t-1', 3);
    });

    it('ADMIN busca sem filtro de dono', async () => {
      repo.findById.mockResolvedValue(tx('t-1', '2026-12-03T10:00:00.000Z'));
      await service.findOne('t-1', admin);
      expect(repo.findById).toHaveBeenCalledWith('t-1', undefined);
    });
  });
});
