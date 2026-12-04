import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction } from './entities/transaction.entity.js';
import { PaymentMethod } from './enums/payment-method.enum.js';
import { TransactionStatus } from './enums/transaction-status.enum.js';
import { TransactionCursor } from './transactions.cursor.js';

export type CreateTransactionData = Pick<
  Transaction,
  | 'userId'
  | 'courseId'
  | 'amountCents'
  | 'currency'
  | 'status'
  | 'paymentMethod'
  | 'installments'
>;

export interface TransactionFilter {
  userId?: number;
  courseId?: number;
  status?: TransactionStatus;
  paymentMethod?: PaymentMethod;
}

@Injectable()
export class TransactionsRepository {
  constructor(
    @InjectRepository(Transaction)
    private readonly repo: Repository<Transaction>,
  ) {}

  insert(data: CreateTransactionData): Promise<Transaction> {
    return this.repo.save(this.repo.create(data));
  }

  /** Com `userId`, só encontra a transação se ela for desse usuário. */
  findById(id: string, userId?: number): Promise<Transaction | null> {
    return this.repo.findOneBy(userId === undefined ? { id } : { id, userId });
  }

  /** Mais recentes primeiro; traz até `limit` itens após o cursor. */
  findPage(
    filter: TransactionFilter,
    limit: number,
    after?: TransactionCursor,
  ): Promise<Transaction[]> {
    const qb = this.repo.createQueryBuilder('t');

    if (filter.userId !== undefined) {
      qb.andWhere('t.userId = :userId', { userId: filter.userId });
    }
    if (filter.courseId !== undefined) {
      qb.andWhere('t.courseId = :courseId', { courseId: filter.courseId });
    }
    if (filter.status !== undefined) {
      qb.andWhere('t.status = :status', { status: filter.status });
    }
    if (filter.paymentMethod !== undefined) {
      qb.andWhere('t.paymentMethod = :paymentMethod', {
        paymentMethod: filter.paymentMethod,
      });
    }
    if (after) {
      qb.andWhere(
        '(t.createdAt < :afterDate OR (t.createdAt = :afterDate AND t.id < :afterId))',
        { afterDate: after.createdAt, afterId: after.id },
      );
    }

    return qb
      .orderBy('t.createdAt', 'DESC')
      .addOrderBy('t.id', 'DESC')
      .limit(limit)
      .getMany();
  }
}
