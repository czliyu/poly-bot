/**
 * @file WebSocket Client - real-time market data subscriptions
 * Supports Market, User, Sports, and RTDS channels
 */

import { logger } from "../utils/logger";
import type { WsMessage, WsPriceUpdate, WsEventType } from "../types/api";

const DEFAULT_MARKET_HOST = "wss://ws-subscriptions-clob.polymarket.com/ws/market";
const DEFAULT_USER_HOST = "wss://ws-subscriptions-clob.polymarket.com/ws/user";

export interface WsClientConfig {
  marketHost?: string;
  userHost?: string;
  heartbeatIntervalMs?: number;
  reconnectDelayMs?: number;
  maxReconnectAttempts?: number;
}

export type MessageHandler<T = unknown> = (message: WsMessage<T>) => void;

export class WebSocketClient {
  private marketWs: WebSocket | null = null;
  private userWs: WebSocket | null = null;
  private config: Required<WsClientConfig>;
  private marketSubscriptions: Set<string> = new Set();
  private userSubscriptions: Set<string> = new Set();
  private handlers: Map<WsEventType, Set<MessageHandler>> = new Map();
  private marketReconnectAttempts = 0;
  private userReconnectAttempts = 0;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private connected = false;

  constructor(config: WsClientConfig = {}) {
    this.config = {
      marketHost: config.marketHost || DEFAULT_MARKET_HOST,
      userHost: config.userHost || DEFAULT_USER_HOST,
      heartbeatIntervalMs: config.heartbeatIntervalMs || 10000, // 10s
      reconnectDelayMs: config.reconnectDelayMs || 5000,
      maxReconnectAttempts: config.maxReconnectAttempts || 10,
    };
  }

  /**
   * Connect to market channel
   */
  connectMarket(): void {
    if (this.marketWs) {
      this.marketWs.close();
    }

    logger.info("Connecting to market WebSocket channel");
    this.marketWs = new WebSocket(this.config.marketHost);
    this.setupWebSocketHandlers("market", this.marketWs);
  }

  /**
   * Connect to user channel with authentication
   */
  connectUser(auth: {
    apiKey: string;
    secret: string;
    passphrase: string;
  }): void {
    if (this.userWs) {
      this.userWs.close();
    }

    logger.info("Connecting to user WebSocket channel");
    this.userWs = new WebSocket(this.config.userHost);

    this.userWs.onopen = () => {
      // Send authentication after open
      const subscribeMessage = {
        auth: {
          apiKey: auth.apiKey,
          secret: auth.secret,
          passphrase: auth.passphrase,
        },
        markets: Array.from(this.userSubscriptions),
        type: "user",
      };
      this.userWs!.send(JSON.stringify(subscribeMessage));
      logger.info("User WebSocket authenticated");
    };

    this.setupWebSocketHandlers("user", this.userWs);
  }

  /**
   * Setup common WebSocket handlers
   */
  private setupWebSocketHandlers(channel: "market" | "user", ws: WebSocket): void {
    ws.onopen = () => {
      logger.info({ channel }, "WebSocket connected");

      if (channel === "market") {
        this.marketReconnectAttempts = 0;
        // Resubscribe after reconnection
        this.resubscribeMarket();
      } else {
        this.userReconnectAttempts = 0;
      }

      this.connected = true;
      this.startHeartbeat();
    };

    ws.onmessage = (event) => {
      this.handleMessage(event);
    };

    ws.onerror = (error) => {
      logger.error({ channel, error }, "WebSocket error");
    };

    ws.onclose = () => {
      logger.info({ channel }, "WebSocket disconnected");
      this.connected = false;
      this.stopHeartbeat();

      // Try to reconnect
      const attempts = channel === "market"
        ? this.marketReconnectAttempts
        : this.userReconnectAttempts;

      if (attempts < this.config.maxReconnectAttempts) {
        setTimeout(() => {
          logger.info({ channel, attempt: attempts + 1 }, "Reconnecting...");
          if (channel === "market") {
            this.marketReconnectAttempts++;
            this.connectMarket();
          } else {
            this.userReconnectAttempts++;
            // User connection needs auth, caller must reconnect
          }
        }, this.config.reconnectDelayMs);
      } else {
        logger.error({ channel }, "Max reconnect attempts exceeded");
      }
    };
  }

  /**
   * Start heartbeat for connection keepalive
   */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      this.sendPing();
    }, this.config.heartbeatIntervalMs);
  }

  /**
   * Stop heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Send ping
   */
  private sendPing(): void {
    if (this.marketWs && this.marketWs.readyState === WebSocket.OPEN) {
      this.marketWs.send(JSON.stringify({ type: "PING" }));
    }
    if (this.userWs && this.userWs.readyState === WebSocket.OPEN) {
      this.userWs.send(JSON.stringify({ type: "PING" }));
    }
  }

  /**
   * Handle incoming message
   */
  private handleMessage(event: MessageEvent): void {
    try {
      const data = JSON.parse(event.data as string) as WsMessage;

      // PONG response to PING
      if ((data as unknown as string) === "PONG") {
        // Heartbeat received, do nothing
        return;
      }

      // Notify all handlers for this event type
      const handlers = this.handlers.get(data.type);
      if (handlers) {
        handlers.forEach(handler => {
          try {
            handler(data);
          } catch (error) {
            logger.error({ type: data.type, error }, "Error in message handler");
          }
        });
      }

      // Special handling for market resolution
      if (data.type === "market_resolved") {
        logger.info(
          { conditionId: (data.payload as WsMarketResolved).conditionId },
          "Market resolved received"
        );
      }
    } catch (error) {
      logger.error({ error, raw: event.data }, "Failed to parse WebSocket message");
    }
  }

  /**
   * Resubscribe to all market tokens after reconnect
   */
  private resubscribeMarket(): void {
    if (this.marketWs && this.marketWs.readyState === WebSocket.OPEN && this.marketSubscriptions.size > 0) {
      const message = {
        assets_ids: Array.from(this.marketSubscriptions),
        type: "market",
        custom_feature_enabled: true,
      };
      this.marketWs.send(JSON.stringify(message));
      logger.info({ count: this.marketSubscriptions.size }, "Resubscribed to market tokens");
    }
  }

  /**
   * Subscribe to market tokens for real-time updates
   */
  subscribeMarket(tokenIds: string[]): void {
    if (!this.marketWs || this.marketWs.readyState !== WebSocket.OPEN) {
      // Queue subscriptions for when connection opens
      tokenIds.forEach(id => this.marketSubscriptions.add(id));
      return;
    }

    const message = {
      assets_ids: tokenIds,
      operation: "subscribe",
      custom_feature_enabled: true,
    };
    this.marketWs.send(JSON.stringify(message));
    tokenIds.forEach(id => this.marketSubscriptions.add(id));
    logger.debug({ tokenIds }, "Subscribed to market tokens");
  }

  /**
   * Unsubscribe from market tokens
   */
  unsubscribeMarket(tokenIds: string[]): void {
    if (!this.marketWs || this.marketWs.readyState !== WebSocket.OPEN) {
      tokenIds.forEach(id => this.marketSubscriptions.delete(id));
      return;
    }

    const message = {
      assets_ids: tokenIds,
      operation: "unsubscribe",
    };
    this.marketWs.send(JSON.stringify(message));
    tokenIds.forEach(id => this.marketSubscriptions.delete(id));
    logger.debug({ tokenIds }, "Unsubscribed from market tokens");
  }

  /**
   * Subscribe to user updates by condition IDs
   */
  subscribeUser(conditionIds: string[]): void {
    if (!this.userWs || this.userWs.readyState !== WebSocket.OPEN) {
      conditionIds.forEach(id => this.userSubscriptions.add(id));
      return;
    }

    const message = {
      markets: conditionIds,
      operation: "subscribe",
    };
    this.userWs.send(JSON.stringify(message));
    conditionIds.forEach(id => this.userSubscriptions.add(id));
    logger.debug({ conditionIds }, "Subscribed to user updates");
  }

  /**
   * Register a handler for a specific event type
   */
  on<T>(eventType: WsEventType, handler: MessageHandler<T>): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set());
    }
    this.handlers.get(eventType)!.add(handler as MessageHandler);

    // Return unsubscribe function
    return () => {
      this.handlers.get(eventType)?.delete(handler as MessageHandler);
    };
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Get current subscriptions
   */
  getMarketSubscriptions(): string[] {
    return Array.from(this.marketSubscriptions);
  }

  /**
   * Close all connections
   */
  close(): void {
    this.stopHeartbeat();
    if (this.marketWs) {
      this.marketWs.close();
      this.marketWs = null;
    }
    if (this.userWs) {
      this.userWs.close();
      this.userWs = null;
    }
    this.marketSubscriptions.clear();
    this.userSubscriptions.clear();
    this.handlers.clear();
    this.connected = false;
    logger.info("WebSocket connections closed");
  }
}

// Additional types for specific message payloads
interface WsMarketResolved {
  conditionId: string;
  outcomeIndex: number;
  timestamp: number;
}
