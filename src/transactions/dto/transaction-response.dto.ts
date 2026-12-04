import { Transaction } from '../entities/transaction.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { TransactionStatus } from '../enums/transaction-status.enum.js';

export class TransactionResponseDto {
  id: string;
  userId: number;
  courseId: number;
  amountCents: number;
  currency: string;
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  installments: number;
  /** Id do pagamento no gateway; null se o gateway falhou. */
  gatewayPaymentId: string | null;
  /** Código Pix para o cliente pagar (simulado no staging). */
  pixCode: string | null;
  /** Motivo da falha, quando status é failed por erro no gateway. */
  failureReason: string | null;
  createdAt: Date;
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
  /** null quando não há mais páginas. */
  nextCursor: string | null;
}
