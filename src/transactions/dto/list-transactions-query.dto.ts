import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { TransactionStatus } from '../enums/transaction-status.enum.js';

export class ListTransactionsQueryDto {
  /** Filtro só para ADMIN; para CUSTOMER é sempre o próprio usuário. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  courseId?: number;

  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  /** Valor de `nextCursor` da página anterior. */
  @IsOptional()
  @IsString()
  cursor?: string;
}
