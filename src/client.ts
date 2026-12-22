import {
  AuthenticationError,
  Logger,
  RateLimitError,
  YallaPayConfig,
  YallaPayError,
} from './types';

const DEFAULT_BASE_URL = 'https://gateway.yallapaysudan.com/api/v1/gateway';
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_ATTEMPTS = 3;
const FIRST_RETRY_MS = 500;
const MAX_TIMER_MS = 2 ** 31 - 1;

export class YallaPayClient {
  private readonly baseURL: string;
  private readonly timeout: number;
  private readonly logger: Logger;
  // Private, so the key is not shown by console.log, util.inspect or JSON.stringify of the client.
  readonly #authorization: string;

  constructor(config: YallaPayConfig) {
    // Checked here: fetch would otherwise reject a bad key in an error message that contains it.
    if (typeof config?.apiKey !== 'string' || !/^[\x21-\x7e]+$/.test(config.apiKey)) {
      throw new TypeError('apiKey must be a non-empty string of printable ASCII characters');
    }
    const timeout = config.timeout ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isInteger(timeout) || timeout < 1 || timeout > MAX_TIMER_MS) {
      throw new TypeError(
        `timeout must be a whole number of milliseconds from 1 to ${MAX_TIMER_MS}`
      );
    }
    const baseURL = (config.baseURL ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    if (!URL.canParse(baseURL)) {
      throw new TypeError('baseURL must be an absolute URL');
    }
    this.#authorization = `Bearer ${config.apiKey}`;
    this.baseURL = baseURL;
    this.timeout = timeout;
    this.logger = config.logger ?? {};
  }

  /**
   * POSTs once, or up to 3 attempts when safeToRepeat is set. A create call must never be repeated: after a timeout
   * or a 5xx the link may already exist.
   */
  async post<T>(
    path: string,
    body: unknown,
    safeToRepeat: boolean,
    isComplete: (data: T) => boolean
  ): Promise<T> {
    const attempts = safeToRepeat ? MAX_ATTEMPTS : 1;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.send<T>(path, body, isComplete);
      } catch (error) {
        if (attempt >= attempts || !isGatewayFault(error)) {
          throw error;
        }
        this.logger.warn?.('YallaPay call failed, retrying', { path, attempt });
        await sleep(FIRST_RETRY_MS * 2 ** (attempt - 1) * (0.5 + Math.random()));
      }
    }
  }

  private async send<T>(path: string, body: unknown, isComplete: (data: T) => boolean): Promise<T> {
    this.logger.debug?.('YallaPay request', { path });
    let response: Response;
    try {
      response = await fetch(this.baseURL + path, {
        method: 'POST',
        headers: {
          Authorization: this.#authorization,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        // A redirect would send the payment data to another address.
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeout),
      });
    } catch (cause) {
      throw new YallaPayError('Could not reach YallaPay', 0, undefined, { cause });
    }

    let text: string;
    try {
      text = await response.text();
    } catch (cause) {
      throw new YallaPayError('Connection lost while reading the response', 0, undefined, {
        cause,
      });
    }
    const data = parse(text);
    if (response.status === 401) {
      throw new AuthenticationError(
        data?.responseMessage ?? 'YallaPay rejected the API key',
        data?.responseCode
      );
    }
    if (response.status === 429) {
      throw new RateLimitError(
        data?.responseMessage ?? 'YallaPay rate limit reached',
        data?.responseCode
      );
    }
    if (!response.ok) {
      throw new YallaPayError(
        data?.responseMessage ?? `HTTP ${response.status}`,
        response.status,
        data?.responseCode
      );
    }
    if (data === undefined) {
      throw new YallaPayError('Unreadable response from YallaPay', response.status);
    }
    if (data.responseCode !== undefined && data.responseCode !== '0') {
      throw new YallaPayError(
        data.responseMessage ?? 'YallaPay API error',
        response.status,
        data.responseCode
      );
    }
    if (!isComplete(data as T)) {
      throw new YallaPayError('YallaPay answered without the expected fields', response.status);
    }
    return data as T;
  }
}

/** Network failure (status 0), throttling or a 5xx. A rejected request is the caller's error. */
function isGatewayFault(error: unknown): boolean {
  const status = error instanceof YallaPayError ? error.statusCode : undefined;
  return status === 0 || status === 429 || (status !== undefined && status >= 500);
}

interface GatewayBody {
  responseCode?: string;
  responseMessage?: string;
}

function parse(text: string): GatewayBody | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === 'object' ? (value as GatewayBody) : undefined;
  } catch {
    return undefined;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
