
import axios, { AxiosInstance } from "axios";

export interface YallaPayConfig {
  apiKey: string;
  baseURL?: string;
}

export class YallaPayClient {
  private http: AxiosInstance;

  constructor(config: YallaPayConfig) {
    this.http = axios.create({
      baseURL: config.baseURL || "https://api.yallapaysudan.com",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json"
      }
    });
  }

  get client() {
    return this.http;
  }
}
