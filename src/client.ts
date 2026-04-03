import axios, { AxiosInstance, AxiosResponse } from 'axios';
import {
  YallaPayConfig,
  YallaPayError,
  AuthenticationError,
  RateLimitError,
  WebhookEvent,
} from './types';
import crypto from 'crypto';

export class YallaPayClient {
  private http: AxiosInstance;

  constructor(config: YallaPayConfig) {
    this.http = axios.create({
      baseURL: config.baseURL || 'https://gateway.yallapaysudan.com/api/v1/gateway',
      timeout: config.timeout || 30000,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    // Add response interceptor for error handling
    this.http.interceptors.response.use(
      (response: AxiosResponse) => {
        // Check YallaPay response code
        if (response.data && response.data.responseCode !== '0') {
          throw new YallaPayError(
            response.data.responseMessage || 'YallaPay API error',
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
            throw new AuthenticationError('Invalid API key or authentication failed');
          } else if (status === 429) {
            throw new RateLimitError('Rate limit exceeded');
          } else if (data && data.responseCode) {
            throw new YallaPayError(
              data.responseMessage || 'YallaPay API error',
              status,
              data.responseCode
            );
          } else {
            throw new YallaPayError(`HTTP ${status}: ${error.message}`, status);
          }
        } else if (error.request) {
          throw new YallaPayError('Network error: No response from server');
        } else {
          throw new YallaPayError(`Request error: ${error.message}`);
        }
      }
    );
  }

  async post(url: string, data?: unknown) {
    return this.http.post(url, data);
  }

  /**
   * Verify webhook signature from YallaPay
   * @param rawBody Raw request body as Buffer
   * @param signature YallaPay-Signature header value
   * @param secret Webhook secret key from dashboard
   * @param toleranceMs Timestamp tolerance in milliseconds (default 5 minutes)
   * @returns true if valid
   */
  verifyWebhook(
    rawBody: Buffer,
    signature: string,
    timestamp: string,
    secret: string,
    toleranceMs: number = 300000
  ): boolean {
    try {
      // Verify timestamp is recent
      const now = Date.now();
      const eventTime = parseInt(timestamp);
      if (Math.abs(now - eventTime) > toleranceMs) {
        return false;
      }

      // Verify HMAC-SHA256 signature
      const expectedSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

      return crypto.timingSafeEqual(
        Buffer.from(signature, 'hex'),
        Buffer.from(expectedSignature, 'hex')
      );
    } catch {
      return false;
    }
  }

  /**
   * Parse webhook payload
   * @param rawBody Raw request body as string
   * @returns Parsed WebhookEvent
   */
  parseWebhook(rawBody: string): WebhookEvent {
    return JSON.parse(rawBody);
  }
}
