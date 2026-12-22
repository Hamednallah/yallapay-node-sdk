import { z } from 'zod';
import { ValidationError } from '../types';

const httpUrl = z.url({ protocol: /^https?$/, error: 'must be an http or https URL' });

// Rules from https://yallapaysudan.com/en/docs/web-checkout and /checking-payment-status
const reference = z.string().regex(/\S/, 'is required');

const paymentLink = z
  .object({
    amount: z.number().int('must be whole SDG').min(1000, 'must be at least 1,000 SDG'),
    paymentSuccessfulRedirectUrl: httpUrl.optional(),
    paymentFailedRedirectUrl: httpUrl.optional(),
    clientReferenceId: reference,
    description: z.string().regex(/\S/, 'is required'),
    commissionPaidByCustomer: z.boolean().optional(),
  })
  .strict();

const subscriptionLink = paymentLink.extend({
  subscriptionConfiguration: z
    .object({
      interval: z.enum(['DAY', 'MONTH', 'YEAR']),
      intervalCycle: z.number().int().min(1),
      totalCycles: z.number().int().min(1).optional(),
    })
    .strict(),
});

const paymentStatus = z
  .object({
    clientReferenceId: reference,
    transactionDate: z.iso.date('must be YYYY-MM-DD'),
  })
  .strict();

const webhookEvent = z.object({
  clientReferenceId: z.string(),
  paymentReferenceId: z.string(),
  status: z.string(),
  timestamp: z.number(),
});

function check<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(
      `${what}: ${result.error.issues.map((i) => `${i.path.join('.') || 'input'} ${i.message}`).join(', ')}`
    );
  }
  return result.data;
}

export const validatePaymentLinkParams = (v: unknown) =>
  check(paymentLink, v, 'Invalid payment link');
export const validateSubscriptionPaymentLinkParams = (v: unknown) =>
  check(subscriptionLink, v, 'Invalid subscription link');
export const validatePaymentStatusParams = (v: unknown) =>
  check(paymentStatus, v, 'Invalid status query');
export const validateWebhookEvent = (v: unknown) => check(webhookEvent, v, 'Invalid webhook body');
