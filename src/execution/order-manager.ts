/**
 * @file Order Manager - manages order lifecycle, retries, and status tracking
 */

import { Side, OrderType, type TickSize } from "@polymarket/clob-client-v2";
import { CLOBService } from "../clients/clob-client";
import { logger } from "../utils/logger";
import { getErrorMessage } from "../utils/errors";
import type { TradeSignal, ExecutionResult } from "../types/strategy";
import type { PostOrderResponse } from "../types/api";

export interface OrderManagerConfig {
  maxRetries: number;
  retryDelayMs: number;
  defaultOrderType: OrderType;
  dryRun?: boolean;
}

export interface TrackedOrder {
  id: string;
  signal: TradeSignal;
  status: "pending" | "filled" | "partial" | "canceled" | "rejected";
  createdAt: number;
  updatedAt: number;
  executedSize?: number;
  executedPrice?: number;
  fee?: number;
}

const DEFAULT_CONFIG: OrderManagerConfig = {
  maxRetries: 3,
  retryDelayMs: 1000,
  defaultOrderType: OrderType.GTC,
  dryRun: false,
};

export class OrderManager {
  private clob: CLOBService;
  private config: OrderManagerConfig;
  private trackedOrders: Map<string, TrackedOrder> = new Map();

  constructor(clob: CLOBService, config: Partial<OrderManagerConfig> = {}) {
    this.clob = clob;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Execute a trade signal
   */
  async executeSignal(signal: TradeSignal, dryRunOverride?: boolean): Promise<ExecutionResult> {
    const startTime = Date.now();
    const isDryRun = dryRunOverride ?? this.config.dryRun;

    try {
      // Validate price conforms to tick size
      // Tick size should be fetched before calling this
      const options = {
        tickSize: this.getTickSizeForPrice(signal.expectedPrice) as TickSize,
        negRisk: signal.metadata?.negRisk as boolean || false,
      };

      // Calculate acceptable price range with slippage
      const maxAcceptablePrice = this.applySlippage(
        signal.expectedPrice,
        signal.side,
        signal.maxSlippage
      );

      logger.debug(
        {
          conditionId: signal.conditionId,
          tokenId: signal.tokenId,
          side: signal.side,
          expectedPrice: signal.expectedPrice,
          maxAcceptablePrice,
          size: signal.size,
        },
        "Executing trade signal" + (isDryRun ? " [DRY-RUN - SIMULATED]" : "")
      );

      // Map string order type to enum
      const mapOrderType = (t: "Gtc" | "Fok" | "Fak"): OrderType => {
        switch (t) {
          case "Gtc": return OrderType.GTC;
          case "Fok": return OrderType.FOK;
          case "Fak": return OrderType.FAK;
        }
      };

      // Execute with retries
      let result: PostOrderResponse | null = null;
      let lastError: Error | null = null;

      for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
        try {
          if (signal.orderType === "Fok") {
            // Market order / FOK
            if (isDryRun) {
              logger.info(
                {
                  tokenId: signal.tokenId,
                  side: signal.side,
                  amount: signal.size,
                  price: signal.expectedPrice,
                },
                "DRY-RUN: Simulated market order execution - NO order sent"
              );
              // Simulate successful result
              result = {
                success: true,
                orderID: `dry-run-${Date.now()}`,
              } as PostOrderResponse;
            } else {
              result = await this.clob.createAndPostMarketOrder(
                {
                  tokenId: signal.tokenId,
                  side: signal.side,
                  amount: signal.size,
                  price: signal.expectedPrice,
                },
                options
              );
            }
          } else {
            // Limit order - only GTC and GTD are supported for limit orders
            const expiration = this.getExpirationTimestamp(mapOrderType(signal.orderType) as OrderType.GTC | OrderType.GTD);
            if (isDryRun) {
              logger.info(
                {
                  tokenId: signal.tokenId,
                  side: signal.side,
                  price: signal.expectedPrice,
                  size: signal.size,
                  expiration,
                },
                "DRY-RUN: Simulated limit order execution - NO order sent"
              );
              // Simulate successful result
              result = {
                success: true,
                orderID: `dry-run-${Date.now()}`,
              } as PostOrderResponse;
            } else {
              result = await this.clob.createAndPostOrder(
                {
                  tokenId: signal.tokenId,
                  price: signal.expectedPrice,
                  size: signal.size,
                  side: signal.side,
                  expiration,
                },
                options,
                mapOrderType(signal.orderType) as OrderType.GTC | OrderType.GTD
              );
            }
          }

          if (result.success) {
            break;
          } else {
            lastError = new Error(result.errorMsg || "Order rejected");
            logger.warn(
              { attempt, error: result.errorMsg },
              "Order attempt failed, retrying"
            );
            await this.delay(this.config.retryDelayMs);
          }
        } catch (error) {
          lastError = error as Error;
          logger.warn(
            { attempt, error: getErrorMessage(error) },
            "Order attempt threw error, retrying"
          );
          await this.delay(this.config.retryDelayMs);
        }
      }

      if (!result || !result.success) {
        const errorMsg = lastError ? getErrorMessage(lastError) : "All retry attempts failed";
        return {
          success: false,
          error: errorMsg,
          timestamp: startTime,
        };
      }

      // Track the order
      const tracked: TrackedOrder = {
        id: result.orderID,
        signal,
        status: this.mapStatus(result.status),
        createdAt: startTime,
        updatedAt: Date.now(),
        executedSize: parseFloat(result.takingAmount) / (signal.side === Side.BUY ? signal.expectedPrice : (1 - signal.expectedPrice)),
        executedPrice: signal.expectedPrice,
      };
      this.trackedOrders.set(result.orderID, tracked);

      return {
        success: true,
        orderId: result.orderID,
        actualPrice: signal.expectedPrice,
        executedSize: tracked.executedSize,
        timestamp: startTime,
      };

    } catch (error) {
      return {
        success: false,
        error: getErrorMessage(error),
        timestamp: startTime,
      };
    }
  }

  /**
   * Cancel an open order
   */
  async cancelOrder(orderId: string): Promise<boolean> {
    try {
      await this.clob.cancelOrder(orderId);
      const tracked = this.trackedOrders.get(orderId);
      if (tracked) {
        tracked.status = "canceled";
        tracked.updatedAt = Date.now();
      }
      logger.info({ orderId }, "Order canceled");
      return true;
    } catch (error) {
      logger.error({ orderId, error }, "Failed to cancel order");
      return false;
    }
  }

  /**
   * Cancel all open orders tracked by this manager
   */
  async cancelAllOpen(): Promise<string[]> {
    const openOrders = Array.from(this.trackedOrders.entries())
      .filter(([_, order]) => order.status === "pending" || order.status === "partial")
      .map(([id]) => id);

    if (openOrders.length === 0) {
      return [];
    }

    logger.info({ count: openOrders.length }, "Canceling all open orders");
    const canceled: string[] = [];

    for (const orderId of openOrders) {
      const success = await this.cancelOrder(orderId);
      if (success) {
        canceled.push(orderId);
      }
    }

    return canceled;
  }

  /**
   * Get all tracked orders
   */
  getTrackedOrders(): TrackedOrder[] {
    return Array.from(this.trackedOrders.values());
  }

  /**
   * Get a specific tracked order
   */
  getOrder(orderId: string): TrackedOrder | undefined {
    return this.trackedOrders.get(orderId);
  }

  /**
   * Update order status from WebSocket or polling
   */
  updateOrderStatus(orderId: string, status: TrackedOrder["status"]): void {
    const order = this.trackedOrders.get(orderId);
    if (order) {
      order.status = status;
      order.updatedAt = Date.now();
    }
  }

  /**
   * Calculate the maximum acceptable price with slippage
   */
  private applySlippage(price: number, side: Side, maxSlippage: number): number {
    // For BUY: we can pay up to price * (1 + slippage)
    // For SELL: we accept down to price * (1 - slippage)
    if (side === Side.BUY) {
      return price * (1 + maxSlippage);
    } else {
      return price * (1 - maxSlippage);
    }
  }

  /**
   * Get appropriate tick size based on price precision
   */
  private getTickSizeForPrice(price: number): string {
    // The API actually provides the tick size for each token, this is just a fallback
    if (price >= 0.1) return "0.1";
    if (price >= 0.01) return "0.01";
    if (price >= 0.001) return "0.001";
    return "0.0001";
  }

  /**
   * Get expiration timestamp based on order type
   */
  private getExpirationTimestamp(orderType: OrderType): number | undefined {
    if (orderType === OrderType.GTC) {
      return undefined; // GTC doesn't expire
    }
    // For GTD - expire in 24 hours as default
    return Math.floor(Date.now() / 1000) + 60 + 86400;
  }

  /**
   * Map CLOB status to our status
   */
  private mapStatus(clobStatus: PostOrderResponse["status"]): TrackedOrder["status"] {
    switch (clobStatus) {
      case "live":
      case "delayed":
        return "pending";
      case "matched":
        return "filled";
      case "unmatched":
        return "partial";
      default:
        return "pending";
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
