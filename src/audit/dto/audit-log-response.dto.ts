import { AuditAction } from '../audit-action.enum.js';
import { AuditLog } from '../entities/audit-log.entity.js';

export class AuditLogResponseDto {
  /** @example '121' */
  id: string;
  /** @example 'TRANSACTION_REFUNDED' */
  action: AuditAction;
  /** @example 1 */
  actorId: number | null;
  /** @example 'ADMIN' */
  actorRole: string | null;
  /** @example 'transaction' */
  resourceType: string | null;
  /** @example '1130c2e8-2211-4ca9-a472-52b04105b4c2' */
  resourceId: string | null;
  /** @example '::1' */
  ip: string | null;
  /** @example { "from": "paid", "to": "refunded" } */
  metadata: Record<string, unknown> | null;
  /** @example '2026-12-04T22:10:00.000Z' */
  createdAt: Date;

  static from(log: AuditLog): AuditLogResponseDto {
    return {
      id: log.id,
      action: log.action,
      actorId: log.actorId,
      actorRole: log.actorRole,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      ip: log.ip,
      metadata: log.metadata,
      createdAt: log.createdAt,
    };
  }
}

export class AuditLogPageResponseDto {
  data: AuditLogResponseDto[];
  /**
   * Passe como `beforeId` para a próxima página; null quando acabou.
   * @example '71'
   */
  nextBeforeId: string | null;
}
