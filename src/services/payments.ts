
import { YallaPayClient } from "../client";

export class PaymentsService {
  constructor(private client: YallaPayClient) {}

  async createPayment(data: any) {
    const res = await this.client.client.post("/payments", data);
    return res.data;
  }

  async getPayment(id: string) {
    const res = await this.client.client.get(`/payments/${id}`);
    return res.data;
  }
}
