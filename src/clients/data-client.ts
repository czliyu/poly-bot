/**
 * @file Data API Client - user positions, trades, leaderboards
 * Fully public, no authentication required
 */

import { withRetryRateLimit } from "../utils/retry";
import { ApiError } from "../utils/errors";
import type {
  UserPosition,
  TradeHistory,
  LeaderboardEntry,
} from "../types/api";

const DEFAULT_HOST = "https://data-api.polymarket.com";

export interface DataClientConfig {
  host?: string;
}

export interface GetPositionsParams {
  user: string;
  market?: string[];
  eventId?: number[];
  sizeThreshold?: number;
  redeemable?: boolean;
  mergeable?: boolean;
  limit?: number;
  offset?: number;
  sortBy?:
    | "TOKENS"
    | "CURRENT"
    | "INITIAL"
    | "CASHPNL"
    | "PERCENTPNL"
    | "TITLE"
    | "RESOLVING"
    | "PRICE"
    | "AVGPRICE";
  sortDirection?: "ASC" | "DESC";
  title?: string;
}

export interface GetTradesParams {
  user?: string;
  market?: string[];
  eventId?: number[];
  side?: "BUY" | "SELL";
  limit?: number;
  offset?: number;
  takerOnly?: boolean;
}

export type LeaderboardCategory =
  | "OVERALL"
  | "POLITICS"
  | "SPORTS"
  | "ESPORTS"
  | "CRYPTO"
  | "CULTURE"
  | "MENTIONS"
  | "WEATHER"
  | "ECONOMICS"
  | "TECH"
  | "FINANCE";

export type TimePeriod = "DAY" | "WEEK" | "MONTH" | "ALL";

export interface GetLeaderboardParams {
  category?: LeaderboardCategory;
  timePeriod?: TimePeriod;
  orderBy?: "PNL" | "VOL";
  limit?: number;
  offset?: number;
  user?: string;
  userName?: string;
}

export class DataClient {
  private host: string;

  constructor(config: DataClientConfig = {}) {
    this.host = config.host || DEFAULT_HOST;
  }

  /**
   * Health check
   */
  async status(): Promise<boolean> {
    try {
      const response = await fetch(`${this.host}/`);
      const data = await response.json() as { data: string };
      return data.data === "OK";
    } catch {
      return false;
    }
  }

  /**
   * Get current open positions for a user
   */
  async getPositions(params: GetPositionsParams): Promise<UserPosition[]> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          if (Array.isArray(value)) {
            searchParams.set(key, value.join(","));
          } else {
            searchParams.set(key, String(value));
          }
        }
      });

      const url = `${this.host}/positions?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch positions: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<UserPosition[]>;
    });
  }

  /**
   * Get closed positions for a user
   */
  async getClosedPositions(params: GetPositionsParams): Promise<UserPosition[]> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          if (Array.isArray(value)) {
            searchParams.set(key, value.join(","));
          } else {
            searchParams.set(key, String(value));
          }
        }
      });

      const url = `${this.host}/closed-positions?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch closed positions: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<UserPosition[]>;
    });
  }

  /**
   * Get trade history
   */
  async getTrades(params: GetTradesParams = {}): Promise<TradeHistory[]> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          if (Array.isArray(value)) {
            searchParams.set(key, value.join(","));
          } else {
            searchParams.set(key, String(value));
          }
        }
      });

      const url = `${this.host}/trades?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch trades: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<TradeHistory[]>;
    });
  }

  /**
   * Get trader leaderboard
   */
  async getLeaderboard(
    params: GetLeaderboardParams = {}
  ): Promise<LeaderboardEntry[]> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      });

      const url = `${this.host}/v1/leaderboard?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch leaderboard: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<LeaderboardEntry[]>;
    });
  }

  /**
   * Get builder leaderboard
   */
  async getBuilderLeaderboard(params: {
    timePeriod?: TimePeriod;
    limit?: number;
    offset?: number;
  } = {}): Promise<LeaderboardEntry[]> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      });

      const url = `${this.host}/v1/builders/leaderboard?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch builder leaderboard: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<LeaderboardEntry[]>;
    });
  }

  /**
   * Get total value for a user's positions
   */
  async getTotalValue(user: string): Promise<number> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/value?user=${user}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch total value: ${response.statusText}`,
          response.status
        );
      }

      const data = await response.json();
      return Number(data);
    });
  }

  /**
   * Find top performing traders for copying
   */
  async findTopTraders(options: {
    category?: LeaderboardCategory;
    timePeriod?: TimePeriod;
    limit?: number;
    minPnl?: number;
  }): Promise<LeaderboardEntry[]> {
    const { category = "OVERALL", timePeriod = "WEEK", limit = 20 } = options;

    const leaders = await this.getLeaderboard({
      category,
      timePeriod,
      orderBy: "PNL",
      limit,
    });

    if (options.minPnl !== undefined) {
      return leaders.filter(l => l.pnl >= options.minPnl!);
    }

    return leaders;
  }

  /**
   * Check if a trader has been consistently profitable
   */
  async isConsistentlyProfitable(
    address: string,
    minTrades: number = 10,
    minWinRate: number = 0.5
  ): Promise<{
    consistent: boolean;
    totalTrades: number;
    winRate: number;
    totalPnl: number;
  }> {
    const trades = await this.getTrades({ user: address, limit: 100 });

    if (trades.length < minTrades) {
      return {
        consistent: false,
        totalTrades: trades.length,
        winRate: 0,
        totalPnl: 0,
      };
    }

    // We'd need closed positions for exact win rate
    // This is a quick check based on available data
    const positions = await this.getPositions({ user: address, limit: 50 });
    const closedPositions = await this.getClosedPositions({ user: address, limit: 50 });

    let winningTrades = 0;
    let totalPnl = 0;

    closedPositions.forEach(p => {
      if (p.realizedPnl > 0) {
        winningTrades++;
      }
      totalPnl += p.realizedPnl || 0;
    });

    const winRate = closedPositions.length > 0
      ? winningTrades / closedPositions.length
      : 0;

    return {
      consistent: winRate >= minWinRate && closedPositions.length >= minTrades,
      totalTrades: closedPositions.length,
      winRate,
      totalPnl,
    };
  }
}
