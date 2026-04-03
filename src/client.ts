
import axios, { AxiosInstance, AxiosResponse } from "axios";
import { YallaPayConfig, YallaPayError, AuthenticationError, RateLimitError } from "./types";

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

    // Add response interceptor for error handling
    this.http.interceptors.response.use(
      (response: AxiosResponse) => {
        // Check YallaPay response code
        if (response.data && response.data.responseCode !== "0") {
          throw new YallaPayError(
            response.data.responseMessage || "YallaPay API error",
            response.status,
            response.data.responseCode
          );
        }
        return response;
      },
      (error) => {
        if (error.response) {
          const status = error.response.status;
          const data = error.response.data;

          if (status === 401) {
            throw new AuthenticationError("Invalid API key or authentication failed");
          } else if (status === 429) {
            throw new RateLimitError("Rate limit exceeded");
          } else if (data && data.responseCode) {
            throw new YallaPayError(
              data.responseMessage || "YallaPay API error",
              status,
              data.responseCode
            );
          } else {
            throw new YallaPayError(`HTTP ${status}: ${error.message}`, status);
          }
        } else if (error.request) {
          throw new YallaPayError("Network error: No response from server");
        } else {
          throw new YallaPayError(`Request error: ${error.message}`);
        }
      }
    );
  }

  async post(url: string, data?: any) {
    return this.http.post(url, data);
  }
}
