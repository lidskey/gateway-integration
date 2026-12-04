import { GatewayAction } from '../gateway/gateway.client.js';
import { TransactionStatus } from './enums/transaction-status.enum.js';

/**
 * Status local a partir do status que o gateway devolve na criação.
 * Um status desconhecido mantém PENDING: o pagamento existe no gateway e
 * um admin pode aprovar, recusar ou cancelar depois.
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

/**
 * Transições permitidas para cada ação do admin. O gateway não valida a
 * ordem (aceita estornar o que nunca foi pago), então a regra fica aqui.
 */
export const PAYMENT_ACTIONS: Record<
  GatewayAction,
  { from: TransactionStatus[]; to: TransactionStatus; label: string }
> = {
  approve: {
    from: [TransactionStatus.PENDING],
    to: TransactionStatus.PAID,
    label: 'aprovar',
  },
  decline: {
    from: [TransactionStatus.PENDING],
    to: TransactionStatus.FAILED,
    label: 'recusar',
  },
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
