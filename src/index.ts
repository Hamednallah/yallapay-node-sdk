
import { YallaPayClient } from "./client";
import { PaymentsService } from "./services/payments";
import { YallaPayConfig } from "./types";

export class YallaPay {
  public payments: PaymentsService;

  constructor(config: YallaPayConfig) {
    const client = new YallaPayClient(config);
    this.payments = new PaymentsService(client);
  }
}

export default YallaPay;
