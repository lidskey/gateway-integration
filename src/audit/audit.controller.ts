import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ApiErrors } from '../common/swagger/api-errors.decorator.js';
import { Role } from '../users/enums/role.enum.js';
import { AuditService } from './audit.service.js';
import {
  AuditLogPageResponseDto,
  AuditLogResponseDto,
} from './dto/audit-log-response.dto.js';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto.js';

@Controller('audit-logs')
@Roles(Role.ADMIN)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @ApiErrors({ 400: 'limit must not be greater than 100', 401: true })
  @ApiOperation({
    summary: '[ADMIN] Listar registros de auditoria',
    description:
      'Logins (com sucesso e com falha), cadastros, cancelamentos, estornos e webhooks, do mais recente para o mais antigo. Filtros por `action` e `actorId`; paginação por `beforeId`.',
  })
  @Get()
  async findAll(
    @Query() query: ListAuditLogsQueryDto,
  ): Promise<AuditLogPageResponseDto> {
    const rows = await this.audit.find({
      action: query.action,
      actorId: query.actorId,
      beforeId: query.beforeId,
      limit: query.limit + 1,
    });
    const items = rows.slice(0, query.limit);
    return {
      data: items.map((log) => AuditLogResponseDto.from(log)),
      nextBeforeId:
        rows.length > query.limit ? (items.at(-1)?.id ?? null) : null,
    };
  }
}
