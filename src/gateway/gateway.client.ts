import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Pagamento como o gateway devolve (só os campos que usamos). */
export interface GatewayPayment {
  id: string;
  status: string;
  pix_code?: string;
}

export interface CreatePaymentInput {
  amountCents: number;
  currency: string;
  method: string;
  /** Id da transação local, para rastrear o pagamento nos dois lados. */
  reference: string;
}

/** Ações do gateway que usamos, e o status que cada uma devolve. */
export const GATEWAY_ACTION_STATUS = {
  approve: 'approved',
  decline: 'declined',
  cancel: 'cancelled',
  refund: 'refunded',
} as const;

export type GatewayAction = keyof typeof GATEWAY_ACTION_STATUS;

/** Falha ao falar com o gateway: rede, timeout, resposta de erro ou inválida. */
export class GatewayError extends Error {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

/**
 * Cliente HTTP do gateway de pagamento (staging).
 *
 * Não repete requisições: o gateway não tem chave de idempotência, então
 * repetir um POST pode criar um pagamento duplicado.
 */
@Injectable()
export class GatewayClient {
  private readonly logger = new Logger(GatewayClient.name);
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.baseUrl = config
      .getOrThrow<string>('GATEWAY_BASE_URL')
      .replace(/\/+$/, '');
    this.token = config.getOrThrow<string>('GATEWAY_TOKEN');
    this.timeoutMs = Number(config.get('GATEWAY_TIMEOUT_MS', 10_000));
  }

  createPayment(input: CreatePaymentInput): Promise<GatewayPayment> {
    return this.post(
      '/payments',
      {
        // O gateway trabalha em reais; aqui é o único ponto da conversão.
        amount: input.amountCents / 100,
        currency: input.currency,
        method: input.method,
        reference: input.reference,
      },
      `transação ${input.reference}, ${input.method}, ${input.currency} ${(input.amountCents / 100).toFixed(2)}`,
    );
  }

  runAction(paymentId: string, action: GatewayAction): Promise<GatewayPayment> {
    return this.post(
      `/payments/${encodeURIComponent(paymentId)}/${action}`,
      {},
    );
  }

  /**
   * Faz a chamada e registra uma linha de log com o resultado e a duração.
   * Nunca registra o token nem o corpo inteiro da resposta.
   */
  private async post(
    path: string,
    body: object,
    context?: string,
  ): Promise<GatewayPayment> {
    const started = performance.now();
    const elapsed = () => `${Math.round(performance.now() - started)}ms`;
    const suffix = context ? ` [${context}]` : '';
    try {
      const { payment, httpStatus } = await this.send(path, body);
      this.logger.log(
        `POST ${path} → HTTP ${httpStatus}, pagamento ${payment.id} (${payment.status}) em ${elapsed()}${suffix}`,
      );
      return payment;
    } catch (error) {
      if (error instanceof GatewayError) {
        this.logger.warn(
          `POST ${path} falhou em ${elapsed()}: ${error.message}${suffix}`,
        );
      }
      throw error;
    }
  }

  private async send(
    path: string,
    body: object,
  ): Promise<{ payment: GatewayPayment; httpStatus: number }> {
    let response: Response;
    try {
      response = await fetch(this.baseUrl + path, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new GatewayError(
        timedOut ? 'Gateway não respondeu a tempo' : 'Gateway inacessível',
      );
    }

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const code =
        data && typeof data === 'object' && 'error' in data
          ? String(data.error)
          : 'sem detalhes';
      throw new GatewayError(
        `Gateway respondeu ${response.status} (${code})`,
        response.status,
      );
    }
    if (!isPayment(data)) {
      throw new GatewayError('Resposta do gateway em formato inesperado');
    }
    return { payment: data, httpStatus: response.status };
  }
}

function isPayment(data: unknown): data is GatewayPayment {
  if (!data || typeof data !== 'object') return false;
  const { id, status } = data as Record<string, unknown>;
  return typeof id === 'string' && id !== '' && typeof status === 'string';
}
