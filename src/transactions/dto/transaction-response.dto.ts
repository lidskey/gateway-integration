import { Transaction } from '../entities/transaction.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { TransactionStatus } from '../enums/transaction-status.enum.js';

export class TransactionResponseDto {
  /** @example '1130c2e8-2211-4ca9-a472-52b04105b4c2' */
  id: string;
  /** @example 2 */
  userId: number;
  /** @example 1 */
  courseId: number;
  /** @example 19990 */
  amountCents: number;
  /** @example 'BRL' */
  currency: string;
  /** @example 'pending' */
  status: TransactionStatus;
  /** @example 'pix' */
  paymentMethod: PaymentMethod;
  /** @example 1 */
  installments: number;
  /**
   * Id do pagamento no gateway; null se o gateway falhou.
   * @example 'payments_2cafa2acd664fc34'
   */
  gatewayPaymentId: string | null;
  /**
   * Código Pix para o cliente pagar (simulado no staging).
   * @example 'SIMULATED_PIX_NOT_PAYABLE_payments_2cafa2acd664fc34'
   */
  pixCode: string | null;
  /**
   * Motivo da falha, quando status é failed por erro no gateway.
   * @example null
   */
  failureReason: string | null;
  /** @example '2026-12-04T20:00:00.000Z' */
  createdAt: Date;
  /** @example '2026-12-04T20:00:00.000Z' */
  updatedAt: Date;

  static from(transaction: Transaction): TransactionResponseDto {
    return {
      id: transaction.id,
      userId: transaction.userId,
      courseId: transaction.courseId,
      amountCents: transaction.amountCents,
      currency: transaction.currency,
      status: transaction.status,
      paymentMethod: transaction.paymentMethod,
      installments: transaction.installments,
      gatewayPaymentId: transaction.gatewayPaymentId,
      pixCode: transaction.pixCode,
      failureReason: transaction.failureReason,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    };
  }
}

export class TransactionPageResponseDto {
  data: TransactionResponseDto[];
  /**
   * null quando não há mais páginas.
   * @example null
   */
  nextCursor: string | null;
}
