import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditAction } from '../audit/audit-action.enum.js';
import { AuditService } from '../audit/audit.service.js';
import {
  WEBHOOK_SIGNATURE_HEADER,
  isValidWebhookSignature,
} from '../gateway/webhook-signature.js';

interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: Buffer;
  ip?: string;
}

/**
 * Aceita só webhooks assinados com WEBHOOK_SECRET (HMAC-SHA256 do corpo
 * cru). Roda antes da validação do corpo. Sem segredo configurado, recusa
 * tudo: a rota é pública e não pode ficar aberta por esquecimento.
 */
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  private readonly logger = new Logger(WebhookSignatureGuard.name);
  private readonly secret: string;

  constructor(
    config: ConfigService,
    private readonly audit: AuditService,
  ) {
    this.secret = config.get<string>('WEBHOOK_SECRET') ?? '';
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WebhookRequest>();
    const signature = request.headers[WEBHOOK_SIGNATURE_HEADER];
    if (!this.secret) {
      this.logger.warn('Webhook recusado: WEBHOOK_SECRET não configurado');
    }
    if (
      !this.secret ||
      typeof signature !== 'string' ||
      !request.rawBody ||
      !isValidWebhookSignature(this.secret, request.rawBody, signature)
    ) {
      await this.audit.record({
        action: AuditAction.WEBHOOK_REJECTED,
        ip: request.ip,
        metadata: {
          reason: signature ? 'assinatura inválida' : 'sem assinatura',
        },
      });
      throw new UnauthorizedException('Assinatura do webhook inválida');
    }
    return true;
  }
}
