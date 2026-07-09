/**
 * @file CLOB Client - wraps Polymarket CLOB v2 API
 * Handles authentication, order creation, order posting, and market data queries
 */

import {
  ClobClient,
  type CreateOrderOptions,
  type Side,
  OrderType,
  type ApiKeyCreds,
  type ClobClientOptions,
  type SignedOrder,
  type TradeParams,
} from "@polymarket/clob-client-v2";
import {
  createWalletClient,
  http,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { polygon } from "viem/chains";
import dotenv from "dotenv";
import { logger } from "../utils/logger";
import { withRetryRateLimit } from "../utils/retry";
import {
  ApiError,
  AuthenticationError,
  ConfigurationError,
} from "../utils/errors";
import type {
  OrderBook,
  CLOBOrder,
  PostOrderResponse,
} from "../types/api";

dotenv.config();

const CHAIN_ID = polygon.id;
const DEFAULT_HOST = "https://clob.polymarket.com";

export interface CLOBConfig {
  privateKey: `0x${string}`;
  rpcUrl: string;
  host?: string;
  apiKey?: string;
  apiSecret?: string;
  apiPassphrase?: string;
}

export class CLOBService {
  private client: ClobClient;
  private walletClient: WalletClient;
  private creds: ApiKeyCreds | null = null;
  private config: CLOBConfig;

  constructor(config: CLOBConfig) {
    this.config = config;

    const account = privateKeyToAccount(config.privateKey);
    this.walletClient = createWalletClient({
      account,
      chain: polygon,
      transport: http(config.rpcUrl),
    });

    const clobOptions: ClobClientOptions = {
      host: config.host || DEFAULT_HOST,
      chain: CHAIN_ID,
      signer: this.walletClient,
    };

    // If we have saved API credentials, use them
    if (config.apiKey && config.apiSecret && config.apiPassphrase) {
      this.creds = {
        key: config.apiKey,
        secret: config.apiSecret,
        passphrase: config.apiPassphrase,
      };
    }

    this.client = new ClobClient(clobOptions);
  }

  /**
   * Get the current address
   */
  getAddress(): `0x${string}` {
    return this.walletClient.account!.address;
  }

  /**
   * Get the underlying client
   */
  getClient(): ClobClient {
    return this.client;
  }

  /**
   * Get current API credentials
   */
  getCredentials(): ApiKeyCreds | null {
    return this.creds;
  }

  /**
   * Create or derive API credentials
   * Call this once at startup
   */
  async createOrDeriveApiKey(nonce?: number): Promise<ApiKeyCreds> {
    return await withRetryRateLimit(async () => {
      try {
        const creds = await this.client.createOrDeriveApiKey(nonce);
        this.creds = creds;
        logger.info({ credsId: creds.key }, "API credentials derived");
        return creds;
      } catch (error) {
        throw new AuthenticationError(
          "Failed to derive API credentials",
          error as Error
        );
      }
    });
  }

  /**
   * Check if we're authenticated
   */
  isAuthenticated(): boolean {
    return this.creds !== null;
  }

  /**
   * Get a market's order book
   */
  async getOrderBook(tokenId: string): Promise<OrderBook> {
    return await withRetryRateLimit(async () => {
      const response = await this.client.getOrderBook(tokenId);
      return response as unknown as OrderBook;
    });
  }

  /**
   * Get best price for a side
   */
  async getPrice(tokenId: string, side: Side): Promise<number> {
    return await withRetryRateLimit(async () => {
      const priceStr = await this.client.getPrice(tokenId, side);
      return parseFloat(priceStr);
    });
  }

  /**
   * Get midpoint price
   */
  async getMidpoint(tokenId: string): Promise<number> {
    return await withRetryRateLimit(async () => {
      const midStr = await this.client.getMidpoint(tokenId);
      return parseFloat(midStr);
    });
  }

  /**
   * Get tick size for a token
   */
  async getTickSize(tokenId: string): Promise<string> {
    return await withRetryRateLimit(async () => {
      return this.client.getTickSize(tokenId);
    });
  }

  /**
   * Get fee rate for a token
   */
  async getFeeRate(tokenId: string): Promise<string> {
    return await withRetryRateLimit(async () => {
      const bps = await this.client.getFeeRateBps(tokenId);
      return bps.toString();
    });
  }

  /**
   * Check if market is neg risk
   */
  async isNegRisk(tokenId: string): Promise<boolean> {
    return await withRetryRateLimit(async () => {
      return this.client.getNegRisk(tokenId);
    });
  }

  /**
   * Get all open orders
   */
  async getOpenOrders(): Promise<CLOBOrder[]> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated - call createOrDeriveApiKey first");
    }

    return await withRetryRateLimit(async () => {
      const response = await this.client.getOpenOrders();
      return response as unknown as CLOBOrder[];
    });
  }

  /**
   * Get a single order
   */
  async getOrder(orderId: string): Promise<CLOBOrder> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    return await withRetryRateLimit(async () => {
      const response = await this.client.getOrder(orderId);
      return response as unknown as CLOBOrder;
    });
  }

  /**
   * Get trade history
   */
  async getTrades(params?: TradeParams): Promise<CLOBOrder[]> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    return await withRetryRateLimit(async () => {
      const response = await this.client.getTrades(params);
      return response as unknown as CLOBOrder[];
    });
  }

  /**
   * Create and post a limit order in one call
   */
  async createAndPostOrder(
    params: {
      tokenId: string;
      price: number;
      size: number;
      side: Side;
      expiration?: number;
    },
    options: CreateOrderOptions,
    orderType: OrderType.GTC | OrderType.GTD = OrderType.GTC,
    dryRun: boolean = false
  ): Promise<PostOrderResponse> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    if (dryRun) {
      logger.info(
        {
          tokenId: params.tokenId,
          price: params.price,
          size: params.size,
          side: params.side,
          orderType,
        },
        "DRY-RUN: Simulated limit order - NO order sent to API"
      );
      // Return simulated successful response
      return {
        success: true,
        orderID: `dry-run-${Date.now()}`,
      } as PostOrderResponse;
    }

    return await withRetryRateLimit(async () => {
      const orderData = {
        tokenID: params.tokenId,
        price: params.price,
        size: params.size,
        side: params.side,
        expiration: params.expiration,
      };
      const response = await this.client.createAndPostOrder(
        orderData,
        options,
        orderType
      );
      return response as unknown as PostOrderResponse;
    });
  }

  /**
   * Create and post a market order
   */
  async createAndPostMarketOrder(
    params: {
      tokenId: string;
      side: Side;
      amount: number;
      price: number;
    },
    options: CreateOrderOptions,
    dryRun: boolean = false
  ): Promise<PostOrderResponse> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    if (dryRun) {
      logger.info(
        {
          tokenId: params.tokenId,
          side: params.side,
          amount: params.amount,
          price: params.price,
        },
        "DRY-RUN: Simulated market order - NO order sent to API"
      );
      // Return simulated successful response
      return {
        success: true,
        orderID: `dry-run-${Date.now()}`,
      } as PostOrderResponse;
    }

    const orderData = {
      tokenID: params.tokenId,
      side: params.side,
      amount: params.amount,
      price: params.price,
    };

    return await withRetryRateLimit(async () => {
      const order = await this.client.createMarketOrder(orderData, options);
      const response = await this.client.postOrder(order, OrderType.FOK);
      return response as unknown as PostOrderResponse;
    });
  }

  /**
   * Batch post multiple orders (max 15)
   */
  async postOrders(
    orders: Array<{ order: SignedOrder; orderType: OrderType }>
  ): Promise<PostOrderResponse[]> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    return await withRetryRateLimit(async () => {
      const response = await this.client.postOrders(orders);
      return response as unknown as PostOrderResponse[];
    });
  }

  /**
   * Cancel a single order
   */
  async cancelOrder(orderId: string): Promise<boolean> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    return await withRetryRateLimit(async () => {
      await this.client.cancelOrder({ orderID: orderId });
      return true;
    });
  }

  /**
   * Cancel all open orders
   */
  async cancelAll(): Promise<string[]> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    return await withRetryRateLimit(async () => {
      const result = await this.client.cancelAll();
      return result.canceled;
    });
  }

  /**
   * Get current balance and allowance
   */
  async getBalanceAllowance(): Promise<{
    balance: string;
    allowance: string;
  }> {
    if (!this.isAuthenticated()) {
      throw new ConfigurationError("Not authenticated");
    }

    return await withRetryRateLimit(async () => {
      const result = await this.client.getBalanceAllowance();
      return {
        balance: result.balance,
        allowance: result.allowances[""] || "0",
      };
    });
  }

  /**
   * Calculate the fee for a trade
   * fee = size * feeRate * price * (1 - price)
   */
  calculateFee(
    size: number,
    price: number,
    feeRateBps: number
  ): number {
    // feeRateBps is in basis points (1 bps = 0.01%)
    const feeRate = feeRateBps / 10000;
    return size * feeRate * price * (1 - price);
  }
}
