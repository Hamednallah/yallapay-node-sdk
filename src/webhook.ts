import { createHmac, timingSafeEqual } from 'node:crypto';
import { ValidationError, WebhookEvent } from './types';
import { validateWebhookEvent } from './services/validator';

export interface WebhookCheck {
  /** The raw request body, before any JSON parsing. */
  rawBody: string | Buffer;
  /** YallaPay-Signature header. */
  signature: string | undefined;
  /** YallaPay-TimeStamp header, in milliseconds or seconds since the epoch. */
  timestamp: string | undefined;
  secret: string;
  /** Default 5 minutes, as YallaPay recommends. */
  toleranceMs?: number;
  now?: number;
}

/** HMAC-SHA256 of the raw body, plus a timestamp window against replays. The timestamp is not signed. */
export function verifyWebhook(check: WebhookCheck): boolean {
  const { rawBody, signature, timestamp, secret, toleranceMs = 300000, now = Date.now() } = check;
  if (
    typeof signature !== 'string' ||
    typeof timestamp !== 'string' ||
    !/^\d{1,15}$/.test(timestamp.trim())
  ) {
    return false;
  }
  // An empty secret would sign anything: fail closed.
  if (typeof secret !== 'string' || secret.length === 0) {
    return false;
  }
  if (typeof rawBody !== 'string' && !Buffer.isBuffer(rawBody)) {
    return false;
  }
  // shortcut: the docs do not give the unit; ten digits or fewer is read as seconds.
  const sent = Number(timestamp.trim()) * (timestamp.trim().length <= 10 ? 1000 : 1);
  // Written so that a NaN tolerance or clock rejects instead of accepting.
  if (!(Math.abs(now - sent) <= toleranceMs)) {
    return false;
  }
  const expected = Buffer.from(createHmac('sha256', secret).update(rawBody).digest('hex'));
  const received = Buffer.from(signature.trim().toLowerCase());
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/**
 * Parses a webhook body. Unknown status values are passed through: rejecting them would make YallaPay retry the
 * webhook for 24 hours.
 */
export function parseWebhook(rawBody: string | Buffer): WebhookEvent {
  let body: unknown;
  try {
    body = JSON.parse(rawBody.toString());
  } catch {
    throw new ValidationError('Webhook body is not JSON');
  }
  return validateWebhookEvent(body);
}
