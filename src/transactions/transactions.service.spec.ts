import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CoursesService } from '../courses/courses.service.js';
import { Course } from '../courses/entities/course.entity.js';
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
  const repo = { insert: vi.fn(), findById: vi.fn(), findPage: vi.fn() };
  const users = { findOne: vi.fn() };
  const courses = { findOne: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    users.findOne.mockResolvedValue({ id: 3 });
    courses.findOne.mockResolvedValue(course());
    repo.insert.mockImplementation((data) => Promise.resolve(data));

    const moduleRef = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: TransactionsRepository, useValue: repo },
        { provide: UsersService, useValue: users },
        { provide: CoursesService, useValue: courses },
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
