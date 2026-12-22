import { YallaPayClient } from '../client';
import {
  PaymentLinkParams,
  PaymentLinkResponse,
  PaymentStatusParams,
  PaymentStatusResponse,
  SubscriptionPaymentLinkParams,
} from '../types';
import {
  validatePaymentLinkParams,
  validatePaymentStatusParams,
  validateSubscriptionPaymentLinkParams,
} from './validator';

export class PaymentsService {
  constructor(private readonly client: YallaPayClient) {}

  /** Sent once. After a timeout or a 5xx, look the order up before creating another link. */
  async createPaymentLink(params: PaymentLinkParams): Promise<PaymentLinkResponse> {
    return this.client.post(
      '/generatePaymentLink',
      validatePaymentLinkParams(params),
      false,
      hasUrl
    );
  }

  /** Sent once, like createPaymentLink. */
  async createSubscriptionPaymentLink(
    params: SubscriptionPaymentLinkParams
  ): Promise<PaymentLinkResponse> {
    return this.client.post(
      '/generateSubscriptionPaymentLink',
      validateSubscriptionPaymentLinkParams(params),
      false,
      hasUrl
    );
  }

  /** Up to 3 attempts on network errors, 429 and 5xx. */
  async getPaymentStatus(params: PaymentStatusParams): Promise<PaymentStatusResponse> {
    return this.client.post(
      '/getPaymentStatus',
      validatePaymentStatusParams(params),
      true,
      hasStatus
    );
  }
}

const hasUrl = (link: PaymentLinkResponse) =>
  typeof link.paymentUrl === 'string' && link.paymentUrl.length > 0;
const hasStatus = (status: PaymentStatusResponse) => typeof status.status === 'string';
