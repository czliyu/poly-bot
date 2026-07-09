/**
 * @file Retry utility with exponential backoff
 */

export interface RetryOptions {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffFactor: number;
  retryOnError?: (error: Error) => boolean;
}

export const defaultRetryOptions: RetryOptions = {
  maxRetries: 3,
  initialDelayMs: 100,
  maxDelayMs: 5000,
  backoffFactor: 2,
};

/**
 * Retry an async operation with exponential backoff
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const config = { ...defaultRetryOptions, ...options };
  let attempt = 0;
  let delay = config.initialDelayMs;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt++;

      if (attempt >= config.maxRetries) {
        throw error;
      }

      if (config.retryOnError && !config.retryOnError(error as Error)) {
        throw error;
      }

      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay));
      // Exponential backoff
      delay = Math.min(delay * config.backoffFactor, config.maxDelayMs);
    }
  }
}

/**
 * Retry for rate limit errors (429) only
 */
export async function withRetryRateLimit<T>(
  operation: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  return withRetry(operation, {
    ...defaultRetryOptions,
    maxRetries: 5,
    initialDelayMs: 1000,
    retryOnError: (error) => {
      const message = error.message?.toLowerCase() || "";
      return message.includes("429") || message.includes("too many requests");
    },
    ...options,
  });
}
