import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { AuditAction } from '../audit-action.enum.js';

export class ListAuditLogsQueryDto {
  /** @example 'LOGIN_FAILED' */
  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  /** @example 2 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actorId?: number;

  /** @example 50 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  /**
   * Próxima página: o `nextBeforeId` da resposta anterior.
   * @example '120'
   */
  @IsOptional()
  @IsNumberString()
  beforeId?: string;
}
