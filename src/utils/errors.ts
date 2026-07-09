/**
 * @file Custom error classes and error handling utilities
 */

export class BotError extends Error {
  public readonly code: string;
  public readonly cause?: Error;

  constructor(message: string, code: string, cause?: Error) {
    super(message);
    this.name = "BotError";
    this.code = code;
    this.cause = cause;

    // Maintain proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, BotError);
    }
  }
}

export class ApiError extends BotError {
  public readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number,
    code: string = "api_error",
    cause?: Error
  ) {
    super(message, code, cause);
    this.name = "ApiError";
    this.statusCode = statusCode;
  }
}

export class AuthenticationError extends BotError {
  constructor(message: string, cause?: Error) {
    super(message, "authentication_failed", cause);
    this.name = "AuthenticationError";
  }
}

export class InsufficientBalanceError extends BotError {
  constructor(message: string = "Insufficient balance for trade") {
    super(message, "insufficient_balance");
    this.name = "InsufficientBalanceError";
  }
}

export class OrderRejectedError extends BotError {
  public readonly orderId?: string;

  constructor(message: string, orderId?: string) {
    super(message, "order_rejected");
    this.name = "OrderRejectedError";
    this.orderId = orderId;
  }
}

export class ConfigurationError extends BotError {
  constructor(message: string) {
    super(message, "configuration_error");
    this.name = "ConfigurationError";
  }
}

/**
 * Wrap an async function with error handling that logs and rethrows
 */
export function wrapError<T extends (...args: unknown[]) => Promise<unknown>>(
  fn: T,
  errorMessage: string
): T {
  return (async (...args: unknown[]) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof BotError) {
        throw error;
      }
      throw new BotError(errorMessage, "unexpected_error", error as Error);
    }
  }) as T;
}

/**
 * Check if an error is a rate limit error
 */
export function isRateLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes("429") || message.includes("too many requests");
}

/**
 * Get a safe error message from anything
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
