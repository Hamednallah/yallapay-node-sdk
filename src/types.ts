// API Request and Response Types for YallaPay SDK

export interface YallaPayConfig {
  apiKey: string;
  baseURL?: string;
  timeout?: number;
  retries?: number;
  mode?: 'test' | 'live';
}

export interface PaymentLinkParams {
  amount: number;
  paymentSuccessfulRedirectUrl: string;
  paymentFailedRedirectUrl: string;
  clientReferenceId: string;
  description: string;
  commissionPaidByCustomer?: boolean;
}

export interface SubscriptionConfig {
  interval: 'DAY' | 'MONTH' | 'YEAR';
  intervalCycle: number;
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
  transactionDate: string; // YYYY-MM-DD
}

export interface PaymentStatusResponse {
  clientReferenceId: string;
  paymentReferenceId: string;
  status: 'SUCCESSFUL' | 'FAILED' | 'CANCELLED' | 'REVOKED' | 'EXPIRED';
  amount: number;
  paymentDate: string;
  paymentTime: string;
}

export interface WebhookEvent {
  clientReferenceId: string;
  paymentReferenceId: string;
  status: 'SUCCESSFUL' | 'FAILED' | 'CANCELLED';
  timestamp: number;
}

// Error types
export class YallaPayError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public responseCode?: string
  ) {
    super(message);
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
  constructor(message: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class RateLimitError extends YallaPayError {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}
