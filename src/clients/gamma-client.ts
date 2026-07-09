/**
 * @file Gamma API Client - market discovery and metadata
 * Fully public, no authentication required
 */

import { withRetryRateLimit } from "../utils/retry";
import { ApiError } from "../utils/errors";
import type {
  GammaEvent,
  GammaMarket,
  GammaTag,
  GammaSeries,
} from "../types/api";

const DEFAULT_HOST = "https://gamma-api.polymarket.com";

export interface GammaClientConfig {
  host?: string;
}

export interface GetEventsParams {
  active?: boolean;
  closed?: boolean;
  archived?: boolean;
  featured?: boolean;
  tagId?: string;
  excludeTagId?: string;
  tagSlug?: string;
  volumeMin?: number;
  volumeMax?: number;
  liquidityMin?: number;
  liquidityMax?: number;
  startDateMin?: string;
  startDateMax?: string;
  endDateMin?: string;
  endDateMax?: string;
  seriesId?: string;
  titleSearch?: string;
  limit?: number;
  afterCursor?: string;
  order?: string;
  ascending?: boolean;
}

export interface GetMarketsParams {
  id?: string;
  slug?: string;
  closed?: boolean;
  active?: boolean;
  tagId?: string;
  volumeNumMin?: number;
  volumeNumMax?: number;
  liquidityNumMin?: number;
  liquidityNumMax?: number;
  limit?: number;
  afterCursor?: string;
}

export class GammaClient {
  private host: string;

  constructor(config: GammaClientConfig = {}) {
    this.host = config.host || DEFAULT_HOST;
  }

  /**
   * Health check
   */
  async status(): Promise<boolean> {
    try {
      const response = await fetch(`${this.host}/status`);
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * List events with keyset pagination
   */
  async getEvents(params: GetEventsParams = {}): Promise<{
    events: GammaEvent[];
    nextCursor: string | null;
  }> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      });

      const url = `${this.host}/events/keyset?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch events: ${response.statusText}`,
          response.status
        );
      }

      const data = await response.json() as {
        events: GammaEvent[];
        next_cursor: string | null;
      };
      return {
        events: data.events || [],
        nextCursor: data.next_cursor || null,
      };
    });
  }

  /**
   * Get a single event by ID
   */
  async getEventById(id: string): Promise<GammaEvent> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/events/${id}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch event ${id}: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<GammaEvent>;
    });
  }

  /**
   * Get a single event by slug
   */
  async getEventBySlug(slug: string): Promise<GammaEvent> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/events/slug/${slug}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch event ${slug}: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<GammaEvent>;
    });
  }

  /**
   * List markets with keyset pagination
   */
  async getMarkets(params: GetMarketsParams = {}): Promise<{
    markets: GammaMarket[];
    nextCursor: string | null;
  }> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      });

      const url = `${this.host}/markets/keyset?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch markets: ${response.statusText}`,
          response.status
        );
      }

      const data = await response.json() as {
        markets: GammaMarket[];
        next_cursor: string | null;
      };
      return {
        markets: data.markets || [],
        nextCursor: data.next_cursor || null,
      };
    });
  }

  /**
   * Get a single market by ID
   */
  async getMarketById(id: string): Promise<GammaMarket> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/markets/${id}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch market ${id}: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<GammaMarket>;
    });
  }

  /**
   * Get a single market by slug
   */
  async getMarketBySlug(slug: string): Promise<GammaMarket> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/markets/slug/${slug}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch market ${slug}: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<GammaMarket>;
    });
  }

  /**
   * List all tags
   */
  async getTags(): Promise<GammaTag[]> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/tags`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch tags: ${response.statusText}`,
          response.status
        );
      }

      const data = await response.json() as GammaTag[];
      return data || [];
    });
  }

  /**
   * Get tag by slug
   */
  async getTagBySlug(slug: string): Promise<GammaTag> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/tags/slug/${slug}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch tag ${slug}: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<GammaTag>;
    });
  }

  /**
   * List all series
   */
  async getSeries(): Promise<GammaSeries[]> {
    return await withRetryRateLimit(async () => {
      const url = `${this.host}/series`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Failed to fetch series: ${response.statusText}`,
          response.status
        );
      }

      const data = await response.json() as GammaSeries[];
      return data || [];
    });
  }

  /**
   * Search public data
   */
  async search(query: string, options: {
    eventsStatus?: string;
    eventsTag?: string;
    limitPerType?: number;
  } = {}): Promise<{
    events: GammaEvent[];
    tags: GammaTag[];
    profiles: unknown[];
    pagination: { hasMore: boolean; totalResults: number };
  }> {
    return await withRetryRateLimit(async () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q", query);

      Object.entries(options).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      });

      const url = `${this.host}/public-search?${searchParams.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new ApiError(
          `Search failed: ${response.statusText}`,
          response.status
        );
      }

      return response.json() as Promise<{
        events: GammaEvent[];
        tags: GammaTag[];
        profiles: unknown[];
        pagination: { hasMore: boolean; totalResults: number };
      }>;
    });
  }

  /**
   * Parse clobTokenIds from a market (returns as array)
   */
  static parseClobTokenIds(market: GammaMarket): string[] {
    try {
      return JSON.parse(market.clobTokenIds) as string[];
    } catch {
      return [];
    }
  }

  /**
   * Parse outcomes from a market
   */
  static parseOutcomes(market: GammaMarket): string[] {
    try {
      return JSON.parse(market.outcomes) as string[];
    } catch {
      return [];
    }
  }

  /**
   * Parse current outcome prices
   */
  static parseOutcomePrices(market: GammaMarket): number[] {
    try {
      const prices = JSON.parse(market.outcomePrices) as string[];
      return prices.map(p => parseFloat(p));
    } catch {
      return [];
    }
  }
}
