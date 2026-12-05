import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GatewayClient } from './gateway.client.js';
import { WEBHOOK_SIGNATURE_HEADER, signWebhook } from './webhook-signature.js';

/**
 * Faz o papel do cliente pagando o Pix e do gateway avisando a API.
 *
 * O gateway de staging não envia webhooks e não alcança uma API em
 * localhost. Com PAYMENT_AUTO_CONFIRM=true, alguns segundos depois da
 * compra o simulador aprova o pagamento no gateway real e envia à API o
 * webhook assinado, pelo mesmo endpoint que um gateway de produção usaria.
 */
@Injectable()
export class PaymentSimulator implements OnModuleDestroy {
  private readonly logger = new Logger(PaymentSimulator.name);
  private readonly timers = new Set<NodeJS.Timeout>();
  private readonly enabled: boolean;
  private readonly delayMs: number;
  private readonly webhookUrl: string;
  private readonly secret: string;

  constructor(
    private readonly gateway: GatewayClient,
    config: ConfigService,
  ) {
    this.secret = config.get<string>('WEBHOOK_SECRET') ?? '';
    this.delayMs = Number(config.get('PAYMENT_AUTO_CONFIRM_DELAY_MS', 5_000));
    this.webhookUrl =
      config.get<string>('WEBHOOK_URL') ??
      `http://localhost:${config.get('PORT', 3000)}/webhooks/gateway`;
    this.enabled = config.get('PAYMENT_AUTO_CONFIRM') === 'true';
    if (this.enabled && !this.secret) {
      this.enabled = false;
      this.logger.warn(
        'PAYMENT_AUTO_CONFIRM=true, mas WEBHOOK_SECRET está vazio: confirmação automática desligada',
      );
    }
  }

  /** Agenda a confirmação de um pagamento pendente, se o simulador estiver ligado. */
  schedule(paymentId: string): void {
    if (!this.enabled) return;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      void this.confirm(paymentId);
    }, this.delayMs);
    this.timers.add(timer);
  }

  /** Aprova no gateway e envia o webhook assinado. Nunca lança: só registra. */
  async confirm(paymentId: string): Promise<void> {
    try {
      const { status } = await this.gateway.runAction(paymentId, 'approve');
      const body = JSON.stringify({ paymentId, status });
      const response = await fetch(this.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [WEBHOOK_SIGNATURE_HEADER]: signWebhook(this.secret, body),
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        this.logger.warn(
          `Webhook do pagamento ${paymentId} recusado pela API: HTTP ${response.status}`,
        );
        return;
      }
      this.logger.log(`Webhook enviado: pagamento ${paymentId} ${status}`);
    } catch (error) {
      this.logger.warn(
        `Falha ao confirmar o pagamento ${paymentId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
}
