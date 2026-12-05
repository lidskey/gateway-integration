import { createHmac } from 'node:crypto';
import { isValidWebhookSignature, signWebhook } from './webhook-signature.js';

describe('assinatura do webhook', () => {
  const secret = 'segredo-de-teste';
  const body = '{"paymentId":"payments_1","status":"approved"}';

  it('assina com HMAC-SHA256 no formato sha256=<hex>', () => {
    const hex = createHmac('sha256', secret).update(body).digest('hex');
    expect(signWebhook(secret, body)).toBe(`sha256=${hex}`);
  });

  it('aceita a assinatura correta, de string ou Buffer', () => {
    const signature = signWebhook(secret, body);
    expect(isValidWebhookSignature(secret, body, signature)).toBe(true);
    expect(isValidWebhookSignature(secret, Buffer.from(body), signature)).toBe(
      true,
    );
  });

  it.each([
    ['corpo alterado', secret, body.replace('approved', 'declined')],
    ['outro segredo', 'outro-segredo', body],
  ])('recusa com %s', (_, key, signedBody) => {
    const signature = signWebhook(key, signedBody);
    expect(isValidWebhookSignature(secret, body, signature)).toBe(false);
  });

  it('recusa assinatura vazia ou de outro tamanho', () => {
    expect(isValidWebhookSignature(secret, body, '')).toBe(false);
    expect(isValidWebhookSignature(secret, body, 'sha256=abc')).toBe(false);
  });
});
