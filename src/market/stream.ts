/**
 * @file Price Stream - aggregates real-time price updates from WebSocket
 * Maintains current best bid/ask for all subscribed tokens
 */

import { WebSocketClient } from "../clients/ws-client";
import { logger } from "../utils/logger";
import type { WsPriceUpdate, WsMessage } from "../types/api";

export interface PriceUpdate {
  tokenId: string;
  bestBid: number;
  bestAsk: number;
  lastPrice: number;
  timestamp: number;
}

export type PriceUpdateHandler = (update: PriceUpdate) => void;

export class PriceStream {
  private ws: WebSocketClient;
  private prices: Map<string, PriceUpdate> = new Map();
  private history: Map<string, PriceUpdate[]> = new Map();
  private handlers: Set<PriceUpdateHandler> = new Set();

  constructor(wsClient: WebSocketClient) {
    this.ws = wsClient;
    this.setupHandlers();
  }

  /**
   * Setup WebSocket message handlers
   */
  private setupHandlers(): void {
    // Handle best bid/ask updates
    this.ws.on("best_bid_ask", (message: WsMessage) => {
      const payload = message.payload as {
        asset_id: string;
        best_bid: number;
        best_ask: number;
      };

      const update: PriceUpdate = {
        tokenId: payload.asset_id,
        bestBid: payload.best_bid,
        bestAsk: payload.best_ask,
        lastPrice: (payload.best_bid + payload.best_ask) / 2,
        timestamp: Date.now(),
      };

      this.processUpdate(update);
    });

    // Handle last trade price updates
    this.ws.on("last_trade_price", (message: WsMessage) => {
      const payload = message.payload as {
        asset_id: string;
        price: string;
      };

      // Get the previous update for this token
      const prev = this.prices.get(payload.asset_id);
      const lastPrice = parseFloat(payload.price);

      const update: PriceUpdate = {
        tokenId: payload.asset_id,
        bestBid: prev?.bestBid || 0,
        bestAsk: prev?.bestAsk || 0,
        lastPrice,
        timestamp: Date.now(),
      };

      this.processUpdate(update);
    });
  }

  /**
   * Process and broadcast an update
   */
  private processUpdate(update: PriceUpdate): void {
    // Store current price
    this.prices.set(update.tokenId, update);

    // Store in history (keep last 100 updates per token)
    let history = this.history.get(update.tokenId);
    if (!history) {
      history = [];
      this.history.set(update.tokenId, history);
    }
    history.push(update);
    if (history.length > 100) {
      history.shift();
    }

    // Notify all handlers
    for (const handler of this.handlers) {
      try {
        handler(update);
      } catch (error) {
        logger.error({ error, tokenId: update.tokenId }, "Error in price update handler");
      }
    }
  }

  /**
   * Subscribe to a token for real-time updates
   */
  subscribe(tokenIds: string[]): void {
    this.ws.subscribeMarket(tokenIds);
    logger.debug({ count: tokenIds.length }, "Subscribed to price stream");
  }

  /**
   * Unsubscribe from a token
   */
  unsubscribe(tokenIds: string[]): void {
    this.ws.unsubscribeMarket(tokenIds);
    tokenIds.forEach(id => {
      this.prices.delete(id);
      this.history.delete(id);
    });
  }

  /**
   * Get current price for a token
   */
  getCurrentPrice(tokenId: string): PriceUpdate | undefined {
    return this.prices.get(tokenId);
  }

  /**
   * Get historical prices for a token within a time window
   */
  getHistory(tokenId: string, windowMs: number): PriceUpdate[] {
    const history = this.history.get(tokenId);
    if (!history) return [];

    const now = Date.now();
    const cutoff = now - windowMs;
    return history.filter(p => p.timestamp >= cutoff);
  }

  /**
   * Calculate percent change from N milliseconds ago to now
   */
  calculatePercentChange(tokenId: string, windowMs: number): number | null {
    const history = this.getHistory(tokenId, windowMs);
    if (history.length < 2) return null;

    const first = history[0];
    const last = history[history.length - 1];

    if (first.lastPrice === 0) return null;

    return (last.lastPrice - first.lastPrice) / first.lastPrice;
  }

  /**
   * Register a handler for price updates
   */
  onUpdate(handler: PriceUpdateHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  /**
   * Get all current prices
   */
  getAllPrices(): Map<string, PriceUpdate> {
    return new Map(this.prices);
  }

  /**
   * Check if we have price data for a token
   */
  hasPrice(tokenId: string): boolean {
    return this.prices.has(tokenId);
  }
}
