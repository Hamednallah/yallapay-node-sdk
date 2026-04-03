
import { YallaPayClient } from "./client";
import { PaymentsService } from "./services/payments";

export class YallaPay {
  public payments: PaymentsService;

  constructor(apiKey: string) {
    const client = new YallaPayClient({ apiKey });
    this.payments = new PaymentsService(client);
  }
}

export default YallaPay;
