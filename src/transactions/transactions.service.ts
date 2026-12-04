import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { isMissingReferenceViolation } from '../common/database/mysql-errors.js';
import { CoursesService } from '../courses/courses.service.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { UsersService } from '../users/users.service.js';
import { Transaction } from './entities/transaction.entity.js';
import { PaymentMethod } from './enums/payment-method.enum.js';
import { TransactionStatus } from './enums/transaction-status.enum.js';
import { decodeCursor, encodeCursor } from './transactions.cursor.js';
import {
  TransactionFilter,
  TransactionsRepository,
} from './transactions.repository.js';

export interface CreateTransactionInput {
  userId: number;
  courseId: number;
  paymentMethod: PaymentMethod;
  installments?: number;
}

export interface ListTransactionsInput extends TransactionFilter {
  limit: number;
  cursor?: string;
}

export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly transactions: TransactionsRepository,
    private readonly users: UsersService,
    private readonly courses: CoursesService,
  ) {}

  async create(input: CreateTransactionInput): Promise<Transaction> {
    const installments = input.installments ?? 1;
    if (installments > 1 && input.paymentMethod !== PaymentMethod.CREDIT_CARD) {
      throw new BadRequestException(
        'Parcelamento disponível apenas para cartão de crédito',
      );
    }

    // Lançam 404 se não existirem.
    await this.users.findOne(input.userId);
    const course = await this.courses.findOne(input.courseId);
    if (!course.active) {
      throw new UnprocessableEntityException(
        `Curso ${course.id} não está disponível para venda`,
      );
    }

    try {
      return await this.transactions.insert({
        userId: input.userId,
        courseId: course.id,
        amountCents: course.priceCents,
        currency: course.currency,
        status: TransactionStatus.PENDING,
        paymentMethod: input.paymentMethod,
        installments,
      });
    } catch (error) {
      // Usuário ou curso removido entre a verificação e o insert.
      if (isMissingReferenceViolation(error)) {
        throw new NotFoundException('Usuário ou curso não encontrado');
      }
      throw error;
    }
  }

  /**
   * Para CUSTOMER a consulta já filtra pelo dono: transação de outra pessoa
   * responde 404, igual a uma inexistente, sem revelar que ela existe.
   */
  async findOne(id: string, viewer: User): Promise<Transaction> {
    const transaction = await this.transactions.findById(
      id,
      ownerScope(viewer),
    );
    if (!transaction) {
      throw new NotFoundException(`Transação ${id} não encontrada`);
    }
    return transaction;
  }

  /** CUSTOMER lista só as próprias transações; ADMIN lista todas. */
  async findPage(
    input: ListTransactionsInput,
    viewer: User,
  ): Promise<TransactionPage> {
    const { limit, cursor, ...filter } = input;
    const owner = ownerScope(viewer);
    if (owner !== undefined) filter.userId = owner;
    const after = cursor ? decodeCursor(cursor) : undefined;

    // Busca um item a mais para saber se existe próxima página.
    const rows = await this.transactions.findPage(filter, limit + 1, after);
    const items = rows.slice(0, limit);
    const last = items.at(-1);

    return {
      items,
      nextCursor:
        rows.length > limit && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    };
  }
}

/** Id do dono a filtrar: o próprio usuário para CUSTOMER, nenhum para ADMIN. */
function ownerScope(viewer: User): number | undefined {
  return viewer.role === Role.ADMIN ? undefined : viewer.id;
}
