import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  isMissingReferenceViolation,
  isUniqueViolation,
} from '../common/database/mysql-errors.js';
import { AuditAction } from '../audit/audit-action.enum.js';
import { AuditService } from '../audit/audit.service.js';
import { CoursesService } from '../courses/courses.service.js';
import {
  GATEWAY_ACTION_STATUS,
  GatewayClient,
  GatewayError,
} from '../gateway/gateway.client.js';
import { PaymentSimulator } from '../gateway/payment-simulator.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { UsersService } from '../users/users.service.js';
import { Transaction } from './entities/transaction.entity.js';
import { PaymentMethod } from './enums/payment-method.enum.js';
import { TransactionStatus } from './enums/transaction-status.enum.js';
import {
  AdminPaymentAction,
  PAYMENT_ACTIONS,
  WEBHOOK_TRANSITIONS,
  WebhookStatus,
  statusFromGateway,
} from './payment-rules.js';
import { decodeCursor, encodeCursor } from './transactions.cursor.js';
import {
  GatewayResultData,
  TransactionFilter,
  TransactionsRepository,
} from './transactions.repository.js';

export interface CreateTransactionInput {
  userId: number;
  courseId: number;
  paymentMethod: PaymentMethod;
  installments?: number;
  /** Header Idempotency-Key: a mesma chave devolve a mesma compra. */
  idempotencyKey?: string;
}

export interface PurchaseResult {
  transaction: Transaction;
  /** true quando a chave já tinha sido usada e a compra original foi devolvida. */
  replayed: boolean;
}

export interface ListTransactionsInput extends TransactionFilter {
  limit: number;
  cursor?: string;
}

export interface WebhookResult {
  transaction: Transaction;
  /** false quando o aviso repete um status já aplicado (idempotência). */
  changed: boolean;
}

export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    private readonly transactions: TransactionsRepository,
    private readonly users: UsersService,
    private readonly courses: CoursesService,
    private readonly gateway: GatewayClient,
    private readonly simulator: PaymentSimulator,
    private readonly audit: AuditService,
  ) {}

  /**
   * Compra com chave de idempotência opcional. Repetir o pedido com a mesma
   * chave (ex.: o cliente não recebeu a resposta e tentou de novo) devolve a
   * transação original sem criar outro pagamento no gateway.
   */
  async purchase(input: CreateTransactionInput): Promise<PurchaseResult> {
    const key = input.idempotencyKey;
    if (!key) return { transaction: await this.create(input), replayed: false };

    const existing = await this.transactions.findByIdempotencyKey(
      input.userId,
      key,
    );
    if (existing) return this.replay(existing, input);

    try {
      return { transaction: await this.create(input), replayed: false };
    } catch (error) {
      // Dois pedidos com a mesma chave ao mesmo tempo: o índice único deixa
      // só um gravar, antes de qualquer chamada ao gateway.
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.transactions.findByIdempotencyKey(
        input.userId,
        key,
      );
      if (!winner) throw error;
      return this.replay(winner, input);
    }
  }

  private replay(
    existing: Transaction,
    input: CreateTransactionInput,
  ): PurchaseResult {
    const samePurchase =
      existing.courseId === input.courseId &&
      existing.paymentMethod === input.paymentMethod &&
      existing.installments === (input.installments ?? 1);
    if (!samePurchase) {
      throw new UnprocessableEntityException(
        'Idempotency-Key já usada em outra compra; gere uma chave nova',
      );
    }
    if (
      existing.status === TransactionStatus.PENDING &&
      !existing.gatewayPaymentId &&
      !existing.failureReason
    ) {
      throw new ConflictException(
        'A compra com esta Idempotency-Key ainda está em processamento; tente de novo em instantes',
      );
    }
    this.logger.log(
      `Idempotency-Key repetida: devolvendo a transação ${existing.id}`,
    );
    return { transaction: existing, replayed: true };
  }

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

    let transaction: Transaction;
    try {
      transaction = await this.transactions.insert({
        userId: input.userId,
        courseId: course.id,
        amountCents: course.priceCents,
        currency: course.currency,
        status: TransactionStatus.PENDING,
        paymentMethod: input.paymentMethod,
        installments,
        idempotencyKey: input.idempotencyKey ?? null,
      });
    } catch (error) {
      // Usuário ou curso removido entre a verificação e o insert.
      if (isMissingReferenceViolation(error)) {
        throw new NotFoundException('Usuário ou curso não encontrado');
      }
      throw error;
    }

    // A transação já está gravada antes da chamada ao gateway, e a chamada
    // fica fora de qualquer transação do banco: se o gateway falhar, o
    // registro permanece, marcado como FAILED e com o motivo.
    try {
      const payment = await this.gateway.createPayment({
        amountCents: transaction.amountCents,
        currency: transaction.currency,
        method: transaction.paymentMethod,
        reference: transaction.id,
      });
      const status = statusFromGateway(payment.status);
      this.logger.log(
        `Transação ${transaction.id}: pagamento ${payment.id} criado, status ${status}`,
      );
      const result = await this.applyGatewayResult(transaction, {
        status,
        gatewayPaymentId: payment.id,
        pixCode: payment.pix_code ?? null,
      });
      // A confirmação chega pelo webhook; em staging, o simulador a envia.
      if (status === TransactionStatus.PENDING) {
        this.simulator.schedule(payment.id);
      }
      return result;
    } catch (error) {
      if (!(error instanceof GatewayError)) throw error;
      this.logger.warn(
        `Falha ao criar pagamento da transação ${transaction.id}: ${error.message}`,
      );
      await this.applyGatewayResult(transaction, {
        status: TransactionStatus.FAILED,
        failureReason: error.message,
      });
      throw new BadGatewayException({
        statusCode: 502,
        error: 'Bad Gateway',
        message:
          'Não foi possível processar o pagamento no gateway; a transação foi registrada como falha',
        transactionId: transaction.id,
      });
    }
  }

  /**
   * Aplica o aviso do gateway (webhook): approved → paid, declined → failed.
   * Só uma transação pending muda. Um aviso repetido não altera nada, e o
   * gateway recebe 200 para parar de reenviar.
   */
  async applyWebhook(
    paymentId: string,
    gatewayStatus: WebhookStatus,
  ): Promise<WebhookResult> {
    const to = WEBHOOK_TRANSITIONS[gatewayStatus];
    const transaction =
      await this.transactions.findByGatewayPaymentId(paymentId);
    if (!transaction) {
      throw new NotFoundException(`Pagamento ${paymentId} não encontrado`);
    }
    if (transaction.status === to) return { transaction, changed: false };

    const updated = await this.transactions.updateIfStatus(
      transaction.id,
      [TransactionStatus.PENDING],
      { status: to },
    );
    if (!updated) {
      // Outro aviso pode ter aplicado o mesmo status ao mesmo tempo.
      const current = await this.transactions.findById(transaction.id);
      if (current?.status === to) {
        return { transaction: current, changed: false };
      }
      throw new ConflictException(
        `Transação ${transaction.id} está ${current?.status ?? transaction.status}; o aviso ${gatewayStatus} foi ignorado`,
      );
    }
    this.logger.log(
      `Webhook: transação ${transaction.id}, pagamento ${paymentId}, ${transaction.status} → ${to}`,
    );
    await this.audit.record({
      action: AuditAction.WEBHOOK_APPLIED,
      resourceType: 'transaction',
      resourceId: transaction.id,
      metadata: { paymentId, gatewayStatus, from: transaction.status, to },
    });
    transaction.status = to;
    return { transaction, changed: true };
  }

  /** Ações do admin sobre o pagamento: cancelar e estornar. */
  async runPaymentAction(
    id: string,
    action: AdminPaymentAction,
    actor?: User,
    ip?: string,
  ): Promise<Transaction> {
    const rule = PAYMENT_ACTIONS[action];
    const transaction = await this.transactions.findById(id);
    if (!transaction) {
      throw new NotFoundException(`Transação ${id} não encontrada`);
    }
    if (!rule.from.includes(transaction.status)) {
      throw new ConflictException(
        `Não é possível ${rule.label} uma transação com status ${transaction.status}`,
      );
    }
    if (!transaction.gatewayPaymentId) {
      throw new ConflictException(
        `Transação ${id} não tem pagamento registrado no gateway`,
      );
    }

    let gatewayStatus: string;
    try {
      ({ status: gatewayStatus } = await this.gateway.runAction(
        transaction.gatewayPaymentId,
        action,
      ));
    } catch (error) {
      if (!(error instanceof GatewayError)) throw error;
      this.logger.warn(
        `Falha ao ${rule.label} a transação ${id} no gateway: ${error.message}`,
      );
      throw new BadGatewayException(
        `Não foi possível ${rule.label} o pagamento no gateway; nada foi alterado`,
      );
    }
    if (gatewayStatus !== GATEWAY_ACTION_STATUS[action]) {
      throw new BadGatewayException(
        `Gateway devolveu status inesperado (${gatewayStatus}); nada foi alterado`,
      );
    }

    const updated = await this.transactions.updateIfStatus(id, rule.from, {
      status: rule.to,
    });
    if (!updated) {
      throw new ConflictException(
        `O status da transação ${id} mudou durante a operação; tente de novo`,
      );
    }
    this.logger.log(
      `Transação ${id}: ${action} no pagamento ${transaction.gatewayPaymentId}, ${transaction.status} → ${rule.to}`,
    );
    await this.audit.record({
      action:
        action === 'cancel'
          ? AuditAction.TRANSACTION_CANCELED
          : AuditAction.TRANSACTION_REFUNDED,
      actor,
      resourceType: 'transaction',
      resourceId: id,
      ip,
      metadata: {
        paymentId: transaction.gatewayPaymentId,
        from: transaction.status,
        to: rule.to,
      },
    });
    transaction.status = rule.to;
    return transaction;
  }

  /** Grava o resultado do gateway numa transação que ainda está PENDING. */
  private async applyGatewayResult(
    transaction: Transaction,
    data: GatewayResultData,
  ): Promise<Transaction> {
    await this.transactions.updateIfStatus(
      transaction.id,
      [TransactionStatus.PENDING],
      data,
    );
    return Object.assign(transaction, data);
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
