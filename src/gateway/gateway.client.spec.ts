import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GatewayClient, GatewayError } from './gateway.client.js';

const config = (values: Record<string, unknown>) =>
  ({
    get: (key: string, fallback?: unknown) => values[key] ?? fallback,
    getOrThrow: (key: string) => {
      if (values[key] === undefined) throw new Error(`faltou ${key}`);
      return values[key];
    },
  }) as unknown as ConfigService;

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('GatewayClient', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let client: GatewayClient;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    client = new GatewayClient(
      config({
        GATEWAY_BASE_URL: 'https://gw.test/api/v1/',
        GATEWAY_TOKEN: 'tok_123',
        GATEWAY_TIMEOUT_MS: 1000,
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('cria pagamento convertendo centavos para reais', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(201, {
        id: 'payments_1',
        status: 'pending',
        pix_code: 'PIX',
      }),
    );

    const payment = await client.createPayment({
      amountCents: 19990,
      currency: 'BRL',
      method: 'pix',
      reference: 'tx-1',
    });

    expect(payment).toMatchObject({ id: 'payments_1', pix_code: 'PIX' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://gw.test/api/v1/payments');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer tok_123' });
    expect(JSON.parse(init?.body as string)).toEqual({
      amount: 199.9,
      currency: 'BRL',
      method: 'pix',
      reference: 'tx-1',
    });
  });

  it('chama a ação no pagamento certo', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { id: 'payments_1', status: 'refunded' }),
    );
    await client.runAction('payments_1', 'refund');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://gw.test/api/v1/payments/payments_1/refund',
    );
  });

  it('transforma resposta de erro em GatewayError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { error: 'invalid_token' }));
    await expect(client.runAction('p', 'approve')).rejects.toMatchObject({
      name: 'GatewayError',
      httpStatus: 401,
      message: 'Gateway respondeu 401 (invalid_token)',
    });
  });

  it('transforma timeout e falha de rede em GatewayError', async () => {
    const timeout = new DOMException('timeout', 'TimeoutError');
    fetchMock.mockRejectedValueOnce(timeout);
    await expect(client.runAction('p', 'approve')).rejects.toThrow(
      'Gateway não respondeu a tempo',
    );

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(client.runAction('p', 'approve')).rejects.toThrow(
      'Gateway inacessível',
    );
  });

  it('recusa resposta 2xx sem id ou status', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { ok: true }));
    await expect(client.runAction('p', 'approve')).rejects.toBeInstanceOf(
      GatewayError,
    );
  });

  describe('logs', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});

    beforeEach(() => {
      log.mockClear();
      warn.mockClear();
    });

    it('registra a chamada com status, id, duração e referência', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(201, { id: 'payments_1', status: 'pending' }),
      );
      await client.createPayment({
        amountCents: 19990,
        currency: 'BRL',
        method: 'pix',
        reference: 'tx-1',
      });

      const [message] = log.mock.calls[0];
      expect(message).toMatch(
        /^POST \/payments → HTTP 201, pagamento payments_1 \(pending\) em \d+ms \[transação tx-1, pix, BRL 199\.90\]$/,
      );
    });

    it('registra a falha como aviso', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(503, { error: 'sandbox_unavailable' }),
      );
      await expect(client.runAction('payments_1', 'approve')).rejects.toThrow();

      const [message] = warn.mock.calls[0];
      expect(message).toMatch(
        /^POST \/payments\/payments_1\/approve falhou em \d+ms: Gateway respondeu 503 \(sandbox_unavailable\)$/,
      );
    });

    it('nunca registra o token', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { id: 'payments_1', status: 'approved' }),
      );
      fetchMock.mockResolvedValueOnce(
        jsonResponse(401, { error: 'invalid_token' }),
      );
      await client.runAction('payments_1', 'approve');
      await expect(client.runAction('payments_1', 'approve')).rejects.toThrow();

      const all = [...log.mock.calls, ...warn.mock.calls].flat().join('\n');
      expect(all).not.toContain('tok_123');
    });
  });
});
