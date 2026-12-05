import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WEBHOOK_SIGNATURE_HEADER,
  isValidWebhookSignature,
} from '../gateway/webhook-signature.js';

interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: Buffer;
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

  constructor(config: ConfigService) {
    this.secret = config.get<string>('WEBHOOK_SECRET') ?? '';
  }

  canActivate(context: ExecutionContext): boolean {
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
      throw new UnauthorizedException('Assinatura do webhook inválida');
    }
    return true;
  }
}
