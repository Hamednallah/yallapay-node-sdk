import { YallaPayClient } from './client';
import { PaymentsService } from './services/payments';
import { YallaPayConfig } from './types';

export class YallaPay {
  readonly payments: PaymentsService;

  constructor(config: YallaPayConfig) {
    this.payments = new PaymentsService(new YallaPayClient(config));
  }
}

export { verifyWebhook, parseWebhook } from './webhook';
export type { WebhookCheck } from './webhook';
export * from './types';
export default YallaPay;
