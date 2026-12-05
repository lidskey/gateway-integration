import { createHmac, timingSafeEqual } from 'node:crypto';

/** Header com a assinatura do webhook: `sha256=<hex>`. */
export const WEBHOOK_SIGNATURE_HEADER = 'x-gateway-signature';

/** Assina o corpo cru do webhook com HMAC-SHA256 e o segredo compartilhado. */
export function signWebhook(secret: string, body: string | Buffer): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

/** Compara em tempo constante, para não vazar a assinatura por tempo de resposta. */
export function isValidWebhookSignature(
  secret: string,
  body: string | Buffer,
  signature: string,
): boolean {
  const expected = Buffer.from(signWebhook(secret, body));
  const received = Buffer.from(signature);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}
