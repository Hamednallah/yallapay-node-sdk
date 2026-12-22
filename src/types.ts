export interface Logger {
  debug?(message: string, meta?: Record<string, unknown>): void;
  warn?(message: string, meta?: Record<string, unknown>): void;
}

export interface YallaPayConfig {
  apiKey: string;
  /** Defaults to the live gateway. */
  baseURL?: string;
  /** Milliseconds per request, default 30000. */
  timeout?: number;
  /** Optional; nothing is logged without one. API keys and payment URLs are never passed to it. */
  logger?: Logger;
}

export interface PaymentLinkParams {
  /** Whole SDG, at least 1,000. */
  amount: number;
  /** Leave out to use the URL set in the YallaPay dashboard. */
  paymentSuccessfulRedirectUrl?: string;
  paymentFailedRedirectUrl?: string;
  clientReferenceId: string;
  description: string;
  commissionPaidByCustomer?: boolean;
}

export interface SubscriptionConfig {
  interval: 'DAY' | 'MONTH' | 'YEAR';
  intervalCycle: number;
  /** Leave out for a subscription without an end. */
  totalCycles?: number;
}

export interface SubscriptionPaymentLinkParams extends PaymentLinkParams {
  subscriptionConfiguration: SubscriptionConfig;
}

export interface PaymentLinkResponse {
  responseCode: string;
  responseMessage: string;
  currentDate: string;
  currentTime: string;
  paymentUrl: string;
}

export interface PaymentStatusParams {
  clientReferenceId: string;
  /** YYYY-MM-DD, the day the payment link was created. */
  transactionDate: string;
}

export type PaymentStatus = 'SUCCESSFUL' | 'FAILED' | 'CANCELLED' | 'REVOKED' | 'EXPIRED';

export interface PaymentStatusResponse {
  clientReferenceId: string;
  paymentReferenceId: string;
  status: PaymentStatus;
  amount: number;
  paymentDate: string;
  paymentTime: string;
}

export interface WebhookEvent {
  clientReferenceId: string;
  paymentReferenceId: string;
  /** Documented values are SUCCESSFUL, FAILED and CANCELLED; others are passed through, not rejected. */
  status: 'SUCCESSFUL' | 'FAILED' | 'CANCELLED' | (string & {});
  timestamp: number;
}

export class YallaPayError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when YallaPay could not be reached or the answer broke off. */
    public statusCode?: number,
    public responseCode?: string,
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.name = 'YallaPayError';
  }
}

export class ValidationError extends YallaPayError {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class AuthenticationError extends YallaPayError {
  constructor(message: string, responseCode?: string) {
    super(message, 401, responseCode);
    this.name = 'AuthenticationError';
  }
}

export class RateLimitError extends YallaPayError {
  constructor(message: string, responseCode?: string) {
    super(message, 429, responseCode);
    this.name = 'RateLimitError';
  }
}
