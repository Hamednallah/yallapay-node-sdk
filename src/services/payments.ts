import { YallaPayClient } from '../client';
import {
  PaymentLinkParams,
  PaymentLinkResponse,
  SubscriptionPaymentLinkParams,
  PaymentStatusParams,
  PaymentStatusResponse,
} from '../types';

export class PaymentsService {
  constructor(private client: YallaPayClient) {}

  async createPaymentLink(params: PaymentLinkParams): Promise<PaymentLinkResponse> {
    const res = await this.client.post('/generatePaymentLink', params);
    return res.data;
  }

  async createSubscriptionPaymentLink(
    params: SubscriptionPaymentLinkParams
  ): Promise<PaymentLinkResponse> {
    const res = await this.client.post('/generateSubscriptionPaymentLink', params);
    return res.data;
  }

  async getPaymentStatus(params: PaymentStatusParams): Promise<PaymentStatusResponse> {
    const res = await this.client['http'].post('/getPaymentStatus', params);
    return res.data;
  }
}
