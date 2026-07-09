/**
 * @file Slippage calculation and protection
 */

import type { OrderBookEntry } from "../types/api";

export interface SlippageCalculation {
  estimatedFillPrice: number;
  estimatedSlippageBps: number;
  enoughLiquidity: boolean;
  remainingSize: number;
}

/**
 * Calculate estimated fill price and slippage for a given order size
 */
export function calculateSlippage(
  orders: OrderBookEntry[],
  targetSize: number,
  side: "buy" | "sell"
): SlippageCalculation {
  let remainingSize = targetSize;
  let totalShares = 0;
  let totalCost = 0;
  let lastPrice = 0;

  // For buy, we take asks in order (lowest to highest)
  // For sell, we take bids in order (highest to lowest)
  // Orders are already sorted correctly from API

  for (const level of orders) {
    lastPrice = level.price;
    const available = Math.min(level.size, remainingSize);
    totalCost += available * level.price;
    totalShares += available;
    remainingSize -= available;

    if (remainingSize <= 0) {
      break;
    }
  }

  const estimatedFillPrice = totalShares > 0 ? totalCost / totalShares : 0;
  const startingPrice = orders[0]?.price || 0;
  const slippageBps = startingPrice > 0
    ? Math.abs((estimatedFillPrice - startingPrice) / startingPrice) * 10000
    : 0;

  return {
    estimatedFillPrice,
    estimatedSlippageBps: slippageBps,
    enoughLiquidity: remainingSize <= 0,
    remainingSize,
  };
}

/**
 * Check if estimated slippage exceeds maximum allowed
 */
export function checkSlippageLimit(
  calculation: SlippageCalculation,
  maxSlippageBps: number
): boolean {
  // Also require enough liquidity
  if (!calculation.enoughLiquidity) {
    return false;
  }
  return calculation.estimatedSlippageBps <= maxSlippageBps;
}

/**
 * Get maximum size we can fill within the given slippage limit
 */
export function getMaxSizeWithinSlippage(
  orders: OrderBookEntry[],
  side: "buy" | "sell",
  maxSlippageBps: number
): number {
  if (orders.length === 0) {
    return 0;
  }

  const bestPrice = orders[0].price;
  const maxAllowedPrice = side === "buy"
    ? bestPrice * (1 + maxSlippageBps / 10000)
    : bestPrice * (1 - maxSlippageBps / 10000);

  let totalSize = 0;

  for (const level of orders) {
    // For buy, stop when price exceeds max allowed
    if (side === "buy" && level.price > maxAllowedPrice) {
      break;
    }
    // For sell, stop when price drops below min allowed
    if (side === "sell" && level.price < maxAllowedPrice) {
      break;
    }
    totalSize += level.size;
  }

  return totalSize;
}

/**
 * Calculate the expected fee for a trade
 * fee = size * feeRate * price * (1 - price)
 */
export function calculateExpectedFee(
  size: number,
  price: number,
  takerFeeBps: number
): number {
  const feeRate = takerFeeBps / 10000;
  return size * feeRate * price * (1 - price);
}

/**
 * Calculate the total cost including fees
 */
export function calculateTotalCost(
  size: number,
  price: number,
  takerFeeBps: number,
  side: "buy" | "sell"
): number {
  const baseCost = side === "buy"
    ? size * price  // Buy: pay price * size for position
    : size * (1 - price);  // Sell: pay (1-price) * size for position

  const fee = calculateExpectedFee(size, price, takerFeeBps);
  return baseCost + fee;
}
