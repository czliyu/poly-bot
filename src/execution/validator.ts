/**
 * @file Order parameter validator - pre-validate orders before sending to API
 * Catches common errors before they get rejected by the exchange
 */

import type { TradeSignal } from "../types/strategy";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate order parameters before sending
 */
export function validateOrderParams(
  signal: TradeSignal,
  tickSize: string,
  minOrderSize: number,
  negRisk: boolean
): ValidationResult {
  const errors: string[] = [];
  const tickSizeNum = parseFloat(tickSize);

  // Check price conforms to tick size
  if (!isValidTickSize(signal.expectedPrice, tickSizeNum)) {
    errors.push(`Price ${signal.expectedPrice} does not conform to tick size ${tickSize}`);
  }

  // Check order size meets minimum
  if (signal.size < minOrderSize) {
    errors.push(`Order size ${signal.size} is below minimum ${minOrderSize}`);
  }

  // Check price is within valid range (0-1 exclusive)
  if (signal.expectedPrice <= 0 || signal.expectedPrice >= 1) {
    errors.push(`Price ${signal.expectedPrice} is outside valid range (0 < price < 1)`);
  }

  // Check slippage is reasonable
  if (signal.maxSlippage < 0 || signal.maxSlippage > 0.1) {
    errors.push(`Max slippage ${signal.maxSlippage} is outside reasonable range (0-0.1)`);
  }

  // Size must be positive
  if (signal.size <= 0) {
    errors.push(`Order size must be positive, got ${signal.size}`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Check if price is a valid tick for the given tick size
 */
export function isValidTickSize(price: number, tickSize: number): boolean {
  // The price must be an exact multiple of tick size
  // Account for floating point precision with a small epsilon
  const remainder = price % tickSize;
  const epsilon = 1e-8;
  return remainder < epsilon || (tickSize - remainder) < epsilon;
}

/**
 * Round price to nearest valid tick
 */
export function roundToTick(price: number, tickSize: number): number {
  const rounded = Math.round(price / tickSize) * tickSize;
  // Fix floating point precision issues
  const decimals = countDecimals(tickSize);
  return Number(rounded.toFixed(decimals));
}

/**
 * Count decimal places for proper rounding
 */
function countDecimals(value: number): number {
  if (Math.floor(value) === value) {
    return 0;
  }
  const str = value.toString();
  if (str.includes("e")) {
    const [base, exp] = str.split("e");
    const exponent = parseInt(exp, 10);
    const baseDecimals = base.includes(".") ? base.split(".")[1].length : 0;
    return baseDecimals - exponent;
  }
  return str.split(".")[1]?.length || 0;
}

/**
 * Validate that total cost for arbitrage is within target
 */
export function validateArbitrageTotal(
  cost1: number,
  cost2: number,
  maxTotal: number
): ValidationResult {
  const total = cost1 + cost2;
  const errors: string[] = [];

  if (total >= maxTotal) {
    errors.push(`Total cost ${total} exceeds target ${maxTotal}`);
  }

  if (cost1 <= 0 || cost2 <= 0) {
    errors.push("Invalid cost: one or more legs has non-positive cost");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
