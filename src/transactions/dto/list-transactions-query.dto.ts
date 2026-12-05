import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { TransactionStatus } from '../enums/transaction-status.enum.js';

export class ListTransactionsQueryDto {
  /**
   * Filtro só para ADMIN; para CUSTOMER é sempre o próprio usuário.
   * @example 2
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  /** @example 1 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  courseId?: number;

  /** @example 'paid' */
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  /** @example 'pix' */
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  /** @example 20 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  /**
   * Valor de `nextCursor` da página anterior.
   * @example 'eyJjcmVhdGVkQXQiOiIyMDI2LTEyLTA0VDIwOjAwOjAwLjAwMFoiLCJpZCI6IjExMzAifQ'
   */
  @IsOptional()
  @IsString()
  cursor?: string;
}
