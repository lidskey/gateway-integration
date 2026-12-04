import { randomUUID } from 'node:crypto';
import {
  CreatePaymentInput,
  GATEWAY_ACTION_STATUS,
  GatewayAction,
  GatewayError,
  GatewayPayment,
} from '../src/gateway/gateway.client.js';

/** Substitui o GatewayClient nos e2e: sem rede e sem gastar o rate limit. */
export class FakeGatewayClient {
  /** Quando true, a próxima chamada falha como se o gateway estivesse fora. */
  failNext = false;

  createPayment(input: CreatePaymentInput): Promise<GatewayPayment> {
    this.throwIfFailing();
    const id = `payments_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    return Promise.resolve({
      id,
      status: 'pending',
      ...(input.method === 'pix' ? { pix_code: `SIMULATED_PIX_${id}` } : {}),
    });
  }

  runAction(id: string, action: GatewayAction): Promise<GatewayPayment> {
    this.throwIfFailing();
    return Promise.resolve({ id, status: GATEWAY_ACTION_STATUS[action] });
  }

  private throwIfFailing() {
    if (this.failNext) {
      this.failNext = false;
      throw new GatewayError('Gateway inacessível');
    }
  }
}
