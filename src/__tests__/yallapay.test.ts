import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import YallaPay, { parseWebhook, ValidationError, verifyWebhook, YallaPayError } from '../index';

type Reply = (req: IncomingMessage, res: ServerResponse, body: string) => void;
interface Seen {
  path: string;
  method?: string;
  type?: string;
  auth?: string;
  body: string;
}

const API_KEY = 'sk_test_do_not_log';
const PAYMENT_URL = 'https://pay.example/secret-link';
const CREATED = JSON.stringify({
  responseCode: '0',
  responseMessage: 'OK',
  paymentUrl: PAYMENT_URL,
});
const PAID = JSON.stringify({ clientReferenceId: 'order-123', status: 'SUCCESSFUL', amount: 1500 });

let server: Server;
let baseURL: string;
let replies: Reply[];
let seen: Seen[];

const json =
  (status: number, body: string): Reply =>
  (_q, res) =>
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(body);
const drop: Reply = (req) => req.socket.destroy();
const breakOff: Reply = (_q, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': '500' });
  res.write('{"clientRef');
  setTimeout(() => res.socket?.destroy(), 20);
};

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({
        path: req.url ?? '',
        method: req.method,
        type: req.headers['content-type'],
        auth: req.headers.authorization,
        body,
      });
      (replies.shift() ?? json(500, '{}'))(req, res, body);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => {
  replies = [];
  seen = [];
});

const order = { amount: 1500, clientReferenceId: 'order-123', description: 'Test payment' };
const sdk = (extra = {}) => new YallaPay({ apiKey: API_KEY, baseURL, timeout: 2000, ...extra });

describe('payment links', () => {
  it('sends the order with the API key and returns the URL', async () => {
    replies = [json(200, CREATED)];

    const link = await sdk().payments.createPaymentLink(order);

    expect(link.paymentUrl).toBe(PAYMENT_URL);
    expect(seen).toHaveLength(1);
    expect(seen[0].path).toBe('/generatePaymentLink');
    expect(seen[0].auth).toBe(`Bearer ${API_KEY}`);
    expect(seen[0].method).toBe('POST');
    expect(seen[0].type).toBe('application/json');
    expect(JSON.parse(seen[0].body)).toEqual(order);
  });

  it('sends every documented field', async () => {
    replies = [json(200, CREATED)];
    const full = {
      ...order,
      paymentSuccessfulRedirectUrl: 'https://shop.example/ok',
      paymentFailedRedirectUrl: 'https://shop.example/fail',
      commissionPaidByCustomer: true,
    };

    await sdk().payments.createPaymentLink(full);

    expect(JSON.parse(seen[0].body)).toEqual(full);
  });

  it('gives up on a gateway that does not answer in time, without a second request', async () => {
    replies = [() => undefined];

    await expect(sdk({ timeout: 200 }).payments.createPaymentLink(order)).rejects.toMatchObject({
      statusCode: 0,
    });
    expect(seen).toHaveLength(1);
  });

  it('fails when a success answer has no payment URL', async () => {
    replies = [json(200, '{}')];

    await expect(sdk().payments.createPaymentLink(order)).rejects.toBeInstanceOf(YallaPayError);
  });

  it('keeps the gateway message on 401', async () => {
    replies = [
      json(
        401,
        JSON.stringify({ responseCode: '7', responseMessage: 'IP address not whitelisted' })
      ),
    ];

    await expect(sdk().payments.createPaymentLink(order)).rejects.toMatchObject({
      name: 'AuthenticationError',
      message: 'IP address not whitelisted',
    });
  });

  it('is sent once when the gateway fails', async () => {
    replies = [json(503, '{}')];

    await expect(sdk().payments.createPaymentLink(order)).rejects.toMatchObject({
      statusCode: 503,
    });
    expect(seen).toHaveLength(1);
  });

  it('is sent once when the connection drops', async () => {
    replies = [drop];

    await expect(sdk().payments.createPaymentLink(order)).rejects.toMatchObject({ statusCode: 0 });
    expect(seen).toHaveLength(1);
  });

  it('does not follow a redirect with the payment data', async () => {
    replies = [
      (_q, res) => res.writeHead(307, { Location: '/elsewhere' }).end(),
      json(200, CREATED),
    ];

    await expect(sdk().payments.createPaymentLink(order)).rejects.toMatchObject({
      statusCode: 307,
    });
    expect(seen.map((s) => s.path)).toEqual(['/generatePaymentLink']);
  });

  it('turns a gateway error code into a YallaPayError', async () => {
    replies = [
      json(200, JSON.stringify({ responseCode: '12', responseMessage: 'Invalid amount' })),
    ];

    await expect(sdk().payments.createPaymentLink(order)).rejects.toMatchObject({
      message: 'Invalid amount',
      responseCode: '12',
    });
  });

  it('sends a subscription to its own endpoint', async () => {
    replies = [json(200, CREATED)];
    const subscription = {
      ...order,
      subscriptionConfiguration: { interval: 'MONTH' as const, intervalCycle: 1 },
    };

    await sdk().payments.createSubscriptionPaymentLink(subscription);

    expect(seen[0].path).toBe('/generateSubscriptionPaymentLink');
    expect(JSON.parse(seen[0].body)).toEqual(subscription);
  });

  it('rejects what YallaPay documents as invalid before any request', async () => {
    await expect(
      sdk().payments.createPaymentLink({ ...order, amount: 999 })
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      sdk().payments.createPaymentLink({ ...order, description: ' ' })
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      sdk().payments.createPaymentLink({
        ...order,
        paymentSuccessRedirectUrl: 'https://typo.example',
      } as never)
    ).rejects.toThrow('Unrecognized key');
    await expect(
      sdk().payments.createPaymentLink({
        ...order,
        paymentFailedRedirectUrl: 'javascript:alert(1)',
      })
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      sdk().payments.createSubscriptionPaymentLink({
        ...order,
        subscriptionConfiguration: { interval: 'WEEK', intervalCycle: 1 },
      } as never)
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      sdk().payments.getPaymentStatus({
        clientReferenceId: 'order-123',
        transactionDate: '03/04/2026',
      })
    ).rejects.toBeInstanceOf(ValidationError);
    expect(seen).toHaveLength(0);
  });

  it('rejects bad client options without echoing the key', () => {
    const key = 'sk_live_secret\nInjected: x';
    let error: unknown;
    try {
      new YallaPay({ apiKey: key });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(TypeError);
    expect(String(error)).not.toContain('sk_live_secret');
    expect(() => new YallaPay({ apiKey: API_KEY, timeout: 0 })).toThrow(TypeError);
    expect(() => new YallaPay({ apiKey: API_KEY, baseURL: 'not a url' })).toThrow(TypeError);
    expect(JSON.stringify(new YallaPay({ apiKey: API_KEY }))).not.toContain(API_KEY);
  });

  it('never gives the API key or the payment URL to the logger', async () => {
    replies = [json(200, CREATED), json(503, '{}'), json(200, PAID)];
    const logged: string[] = [];
    const logger = {
      debug: (m: string, x?: object) => logged.push(m + JSON.stringify(x)),
      warn: (m: string, x?: object) => logged.push(m + JSON.stringify(x)),
    };

    await sdk({ logger }).payments.createPaymentLink(order);
    await sdk({ logger }).payments.getPaymentStatus({
      clientReferenceId: 'order-123',
      transactionDate: '2026-04-03',
    });

    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join('\n')).not.toContain(API_KEY);
    expect(logged.join('\n')).not.toContain(PAYMENT_URL);
  });
});

describe('payment status', () => {
  const query = { clientReferenceId: 'order-123', transactionDate: '2026-04-03' };

  it('is retried until the gateway recovers', async () => {
    replies = [json(503, '{}'), drop, json(200, PAID)];

    const status = await sdk().payments.getPaymentStatus(query);

    expect(status.status).toBe('SUCCESSFUL');
    expect(seen).toHaveLength(3);
  });

  it('is retried when the answer breaks off', async () => {
    replies = [breakOff, breakOff, breakOff];

    await expect(sdk().payments.getPaymentStatus(query)).rejects.toMatchObject({ statusCode: 0 });
    expect(seen).toHaveLength(3);
  });

  it('gives up after three attempts when throttled', async () => {
    replies = [json(429, '{}'), json(429, '{}'), json(429, '{}'), json(200, PAID)];

    await expect(sdk().payments.getPaymentStatus(query)).rejects.toMatchObject({ statusCode: 429 });
    expect(seen).toHaveLength(3);
  });

  it('is not retried when the request is rejected', async () => {
    replies = [json(400, '{}')];

    await expect(sdk().payments.getPaymentStatus(query)).rejects.toBeInstanceOf(YallaPayError);
    expect(seen).toHaveLength(1);
  });
});

describe('webhooks', () => {
  // RFC 4231, test case 2: a signature computed outside this code base.
  const rawBody = 'what do ya want for nothing?';
  const secret = 'Jefe';
  const signature = '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843';
  const now = 1_766_390_400_000;
  const fresh = { rawBody, signature, secret, timestamp: String(now - 60_000), now };

  it('accepts the right signature with a fresh timestamp in ms or seconds', () => {
    expect(verifyWebhook(fresh)).toBe(true);
    expect(verifyWebhook({ ...fresh, timestamp: String(now / 1000 - 60) })).toBe(true);
    expect(
      verifyWebhook({ ...fresh, rawBody: Buffer.from(rawBody), signature: signature.toUpperCase() })
    ).toBe(true);
  });

  it('rejects a tampered body, a wrong or missing signature', () => {
    expect(verifyWebhook({ ...fresh, rawBody: 'what do ya want for something?' })).toBe(false);
    expect(verifyWebhook({ ...fresh, signature: 'abc' })).toBe(false);
    expect(verifyWebhook({ ...fresh, signature: undefined })).toBe(false);
  });

  it('rejects a timestamp more than five minutes off, or missing', () => {
    expect(verifyWebhook({ ...fresh, timestamp: String(now - 360_000) })).toBe(false);
    expect(verifyWebhook({ ...fresh, timestamp: String(now + 360_000) })).toBe(false);
    expect(
      verifyWebhook({ ...fresh, timestamp: String(now - 86_400_000), toleranceMs: Number.NaN })
    ).toBe(false);
    expect(verifyWebhook({ ...fresh, timestamp: undefined })).toBe(false);
    expect(verifyWebhook({ ...fresh, timestamp: 'yesterday' })).toBe(false);
  });

  it('fails closed on an empty secret or a non-string signature', () => {
    const forged = createHmac('sha256', '').update(rawBody).digest('hex');
    expect(verifyWebhook({ ...fresh, secret: '', signature: forged })).toBe(false);
    expect(verifyWebhook({ ...fresh, signature: 42 as never })).toBe(false);
  });

  it('turns a body that is not JSON into a ValidationError', () => {
    expect(() => parseWebhook('not json')).toThrow(ValidationError);
  });

  it('parses an event and keeps an undocumented status instead of failing', () => {
    const body = JSON.stringify({
      clientReferenceId: 'order-123',
      paymentReferenceId: 'p1',
      status: 'REFUNDED',
      timestamp: now,
    });

    expect(parseWebhook(body).status).toBe('REFUNDED');
  });
});
