# YallaPay Sudan SDK for Node.js (unofficial)

A community SDK for the [YallaPay Sudan](https://yallapaysudan.com) payment gateway: payment links, subscriptions,
payment status and webhook verification. It is not made or supported by YallaPay; for accounts, API keys and payments,
contact YallaPay.

Node.js 20 or later. One runtime dependency (`zod`).

## Install

```bash
npm install yallapay-community-sdk
```

## Payment link

```typescript
import YallaPay from 'yallapay-community-sdk';

const yallapay = new YallaPay({ apiKey: process.env.YALLAPAY_API_KEY! });

const link = await yallapay.payments.createPaymentLink({
  amount: 1500, // whole SDG, at least 1,000
  clientReferenceId: 'order-123',
  description: 'Order #123',
  paymentSuccessfulRedirectUrl: 'https://shop.example/paid', // optional: defaults to the dashboard value
  paymentFailedRedirectUrl: 'https://shop.example/failed',
});
// Send the customer to link.paymentUrl
```

A create call is sent **once** and never retried. After a timeout, a lost connection or a 5xx the link may already exist,
so look the order up before creating another one.

## Subscription link

```typescript
await yallapay.payments.createSubscriptionPaymentLink({
  amount: 2000,
  clientReferenceId: 'sub-001',
  description: 'Monthly plan',
  subscriptionConfiguration: { interval: 'MONTH', intervalCycle: 1, totalCycles: 12 }, // no totalCycles: no end
});
```

## Payment status

```typescript
const status = await yallapay.payments.getPaymentStatus({
  clientReferenceId: 'order-123',
  transactionDate: '2026-04-03', // the day the link was created
});
// status.status: SUCCESSFUL, FAILED, CANCELLED, REVOKED or EXPIRED
```

Status queries are retried up to 3 attempts, with exponential backoff and jitter, on network errors, 429 and 5xx.

## Webhooks

Verify the raw body, before any JSON parsing:

```typescript
import express from 'express';
import { verifyWebhook, parseWebhook } from 'yallapay-community-sdk';

app.post('/yallapay/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const valid = verifyWebhook({
    rawBody: req.body,
    signature: req.header('YallaPay-Signature'),
    timestamp: req.header('YallaPay-TimeStamp'),
    secret: process.env.YALLAPAY_WEBHOOK_SECRET!,
  });
  if (!valid) return res.sendStatus(401);

  const event = parseWebhook(req.body); // throws ValidationError on a body that is not a YallaPay event
  // Update the order idempotently: YallaPay retries until it gets a 2xx, for up to 24 hours.
  res.sendStatus(200);
});
```

`verifyWebhook` checks the HMAC-SHA256 signature and rejects a timestamp more than 5 minutes off, as YallaPay
recommends. It returns `false`, never throws, and fails closed on an empty secret. The timestamp is not signed, so
idempotent handling is the real protection against a repeated event. Pass `toleranceMs` to widen the window.

## Options

| Option | Default |
|---|---|
| `apiKey` | required |
| `baseURL` | `https://gateway.yallapaysudan.com/api/v1/gateway` |
| `timeout` | 30000 ms |
| `logger` | none; an object with optional `debug` and `warn` methods. It never receives the API key or payment URLs |

Redirects from the gateway are not followed. YallaPay issues separate test and live API keys and publishes no separate
test URL.

## CommonJS

```javascript
const { YallaPay, verifyWebhook } = require('yallapay-community-sdk');
```

## Errors

| Error | When |
|---|---|
| `ValidationError` | The input breaks a documented rule or has an unknown field; nothing was sent |
| `TypeError` | Bad client options (`apiKey`, `timeout`, `baseURL`), thrown by the constructor |
| `AuthenticationError` | 401, wrong API key |
| `RateLimitError` | 429 |
| `YallaPayError` | Any other failure. `statusCode` is 0 when YallaPay could not be reached; `responseCode` is YallaPay's code |

All except `TypeError` extend `YallaPayError`.

## Development

```bash
npm ci
npm run lint
npm test
npm run build
```

## License

MIT
