import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaymentMethod } from '../enums/payment-method.enum.js';

// O valor não é enviado pelo cliente: vem do preço do curso.
// O comprador também não: vem do token (@CurrentUser).
export class CreateTransactionDto {
  /** @example 1 */
  @IsInt()
  @Min(1)
  courseId: number;

  /** @example 'pix' */
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  /**
   * Parcelas; acima de 1 apenas para cartão de crédito.
   * @example 1
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  installments?: number;
}
