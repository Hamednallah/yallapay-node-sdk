
import axios, { AxiosInstance } from "axios";
import { YallaPayConfig } from "./types";

export class YallaPayClient {
  private http: AxiosInstance;

  constructor(config: YallaPayConfig) {
    this.http = axios.create({
      baseURL: config.baseURL || "https://gateway.yallapaysudan.com/api/v1/gateway",
      timeout: config.timeout || 30000,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json"
      }
    });
  }

  async post(url: string, data?: any) {
    const response = await this.http.post(url, data);
    return response;
  }
}
