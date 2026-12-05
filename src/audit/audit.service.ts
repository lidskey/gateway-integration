import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, LessThan, Repository } from 'typeorm';
import { AuditAction } from './audit-action.enum.js';
import { AuditLog } from './entities/audit-log.entity.js';

export interface AuditEntry {
  action: AuditAction;
  actor?: { id: number; role: string } | null;
  resourceType?: string;
  resourceId?: string | number;
  ip?: string;
  /** Detalhes sem dado pessoal, senha ou token. */
  metadata?: Record<string, unknown>;
}

export interface AuditQuery {
  action?: AuditAction;
  actorId?: number;
  limit: number;
  /** Paginação: traz registros com id menor que este. */
  beforeId?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
  ) {}

  /**
   * Grava um evento. Nunca lança: uma falha na auditoria não pode derrubar
   * a operação principal, mas fica registrada no log da aplicação.
   */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.logs.save(
        this.logs.create({
          action: entry.action,
          actorId: entry.actor?.id ?? null,
          actorRole: entry.actor?.role ?? null,
          resourceType: entry.resourceType ?? null,
          resourceId:
            entry.resourceId === undefined ? null : String(entry.resourceId),
          ip: entry.ip?.slice(0, 45) ?? null,
          metadata: entry.metadata ?? null,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Falha ao gravar auditoria ${entry.action}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Mais recentes primeiro. */
  find(query: AuditQuery): Promise<AuditLog[]> {
    const where: FindOptionsWhere<AuditLog> = {};
    if (query.action) where.action = query.action;
    if (query.actorId !== undefined) where.actorId = query.actorId;
    if (query.beforeId) where.id = LessThan(query.beforeId);
    return this.logs.find({ where, order: { id: 'DESC' }, take: query.limit });
  }
}
