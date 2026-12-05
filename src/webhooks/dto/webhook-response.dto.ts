import { TransactionStatus } from '../../transactions/enums/transaction-status.enum.js';

export class WebhookResponseDto {
  /** @example '1130c2e8-2211-4ca9-a472-52b04105b4c2' */
  transactionId: string;
  /** @example 'paid' */
  status: TransactionStatus;
  /**
   * false quando o aviso repete um status já aplicado: nada muda.
   * @example true
   */
  changed: boolean;
}
