import { IsIn, IsString, Matches, MaxLength } from 'class-validator';
import {
  WEBHOOK_STATUSES,
  type WebhookStatus,
} from '../../transactions/payment-rules.js';

/** Aviso do gateway sobre a mudança de status de um pagamento. */
export class GatewayWebhookDto {
  /**
   * Id do pagamento no gateway (o `gatewayPaymentId` da transação).
   * @example 'payments_2cafa2acd664fc34'
   */
  @IsString()
  @MaxLength(64)
  @Matches(/^payments_/, { message: 'paymentId must start with payments_' })
  paymentId: string;

  /**
   * Novo status do pagamento no gateway.
   * @example 'approved'
   */
  @IsIn(WEBHOOK_STATUSES)
  status: WebhookStatus;
}
