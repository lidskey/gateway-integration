import { ConfigService } from '@nestjs/config';
import { GatewayClient, GatewayError } from './gateway.client.js';
import { PaymentSimulator } from './payment-simulator.js';
import { isValidWebhookSignature } from './webhook-signature.js';

const SECRET = 'segredo-de-teste';

function build(env: Record<string, string>) {
  const gateway = {
    runAction: vi
      .fn()
      .mockResolvedValue({ id: 'payments_1', status: 'approved' }),
  };
  const config = new ConfigService({
    PORT: '3000',
    WEBHOOK_SECRET: SECRET,
    PAYMENT_AUTO_CONFIRM: 'true',
    PAYMENT_AUTO_CONFIRM_DELAY_MS: '5000',
    ...env,
  });
  const simulator = new PaymentSimulator(
    gateway as unknown as GatewayClient,
    config,
  );
  return { simulator, gateway };
}

describe('PaymentSimulator', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock
      .mockReset()
      .mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('depois do intervalo, aprova no gateway e envia o webhook assinado', async () => {
    const { simulator, gateway } = build({});
    simulator.schedule('payments_1');
    expect(gateway.runAction).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5000);

    expect(gateway.runAction).toHaveBeenCalledWith('payments_1', 'approve');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3000/webhooks/gateway');
    expect(JSON.parse(init.body as string)).toEqual({
      paymentId: 'payments_1',
      status: 'approved',
    });
    const signature = (init.headers as Record<string, string>)[
      'x-gateway-signature'
    ];
    expect(
      isValidWebhookSignature(SECRET, init.body as string, signature),
    ).toBe(true);
  });

  it('usa WEBHOOK_URL quando definida', async () => {
    const { simulator } = build({
      WEBHOOK_URL: 'http://api:3000/webhooks/gateway',
    });
    simulator.schedule('payments_1');
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock.mock.calls[0][0]).toBe('http://api:3000/webhooks/gateway');
  });

  it.each([
    ['desligado', { PAYMENT_AUTO_CONFIRM: 'false' }],
    ['sem segredo', { WEBHOOK_SECRET: '' }],
  ])('não faz nada quando %s', async (_, env) => {
    const { simulator, gateway } = build(env);
    simulator.schedule('payments_1');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gateway.runAction).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falha no gateway: não envia webhook nem lança erro', async () => {
    const { simulator, gateway } = build({});
    gateway.runAction.mockRejectedValue(
      new GatewayError('Gateway inacessível'),
    );
    await expect(simulator.confirm('payments_1')).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ao encerrar o app, cancela as confirmações agendadas', async () => {
    const { simulator, gateway } = build({});
    simulator.schedule('payments_1');
    simulator.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(5000);
    expect(gateway.runAction).not.toHaveBeenCalled();
  });
});
