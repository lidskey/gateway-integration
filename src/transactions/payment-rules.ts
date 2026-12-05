import { GatewayAction } from '../gateway/gateway.client.js';
import { TransactionStatus } from './enums/transaction-status.enum.js';

/**
 * Status local a partir do status que o gateway devolve na criação.
 * Um status desconhecido mantém PENDING: o pagamento existe no gateway e
 * a confirmação chega depois, pelo webhook.
 */
export function statusFromGateway(gatewayStatus: string): TransactionStatus {
  switch (gatewayStatus) {
    case 'approved':
      return TransactionStatus.PAID;
    case 'declined':
    case 'failed':
      return TransactionStatus.FAILED;
    default:
      return TransactionStatus.PENDING;
  }
}

/** Ações que só o admin faz; aprovar e recusar chegam pelo webhook. */
export type AdminPaymentAction = Extract<GatewayAction, 'cancel' | 'refund'>;

/**
 * Transições permitidas para cada ação do admin. O gateway não valida a
 * ordem (aceita estornar o que nunca foi pago), então a regra fica aqui.
 */
export const PAYMENT_ACTIONS: Record<
  AdminPaymentAction,
  { from: TransactionStatus[]; to: TransactionStatus; label: string }
> = {
  cancel: {
    from: [TransactionStatus.PENDING],
    to: TransactionStatus.CANCELED,
    label: 'cancelar',
  },
  refund: {
    from: [TransactionStatus.PAID],
    to: TransactionStatus.REFUNDED,
    label: 'estornar',
  },
};

/** Status que o webhook do gateway pode informar, e o status local de cada um. */
export const WEBHOOK_STATUSES = ['approved', 'declined'] as const;
export type WebhookStatus = (typeof WEBHOOK_STATUSES)[number];

export const WEBHOOK_TRANSITIONS: Record<WebhookStatus, TransactionStatus> = {
  approved: TransactionStatus.PAID,
  declined: TransactionStatus.FAILED,
};
