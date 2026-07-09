/**
 * @file Market Finder - discover and filter markets based on criteria
 */

import { GammaClient } from "../clients/gamma-client";
import { logger } from "../utils/logger";
import type { GammaMarket, GammaEvent } from "../types/api";

export interface MarketFilter {
  active?: boolean;
  closed?: boolean;
  tagId?: string;
  tagSlug?: string;
  volumeMin?: number;
  liquidityMin?: number;
  endDateBefore?: string; // ISO date string
  endDateAfter?: string; // ISO date string
  negRisk?: boolean;
  searchText?: string;
  limit?: number;
}

export class MarketFinder {
  private gamma: GammaClient;

  constructor(gammaClient: GammaClient) {
    this.gamma = gammaClient;
  }

  /**
   * Find markets matching filter criteria
   */
  async findMarkets(filter: MarketFilter): Promise<GammaMarket[]> {
    const params = {
      active: filter.active,
      closed: filter.closed,
      tagId: filter.tagId,
      liquidityNumMin: filter.liquidityMin,
      volumeNumMin: filter.volumeMin,
      limit: filter.limit || 50,
    };

    const { markets, nextCursor } = await this.gamma.getMarkets(params);

    logger.debug({ found: markets.length, hasNext: !!nextCursor }, "Found markets matching filter");
    return markets;
  }

  /**
   * Find all active markets by tag slug
   */
  async findByTagSlug(
    tagSlug: string,
    options: {
      activeOnly?: boolean;
      minLiquidity?: number;
      limit?: number;
    } = {}
  ): Promise<GammaMarket[]> {
    const { activeOnly = true, minLiquidity = 0, limit = 50 } = options;

    try {
      const tag = await this.gamma.getTagBySlug(tagSlug);
      if (!tag) {
        logger.warn({ tagSlug }, "Tag not found");
        return [];
      }

      const params = {
        tagId: tag.id,
        active: activeOnly,
        closed: false,
        liquidityNumMin: minLiquidity,
        limit,
      };

      const { markets } = await this.gamma.getMarkets(params);
      logger.info(
        { tagSlug, found: markets.length },
        "Found markets by tag"
      );

      return markets;
    } catch (error) {
      logger.error({ error, tagSlug }, "Error finding markets by tag");
      return [];
    }
  }

  /**
   * Get all tokens from a market
   */
  static getTokenIds(market: GammaMarket): string[] {
    return GammaClient.parseClobTokenIds(market);
  }

  /**
   * Get outcomes from a market
   */
  static getOutcomes(market: GammaMarket): string[] {
    return GammaClient.parseOutcomes(market);
  }

  /**
   * Get current outcome prices
   */
  static getOutcomePrices(market: GammaMarket): number[] {
    return GammaClient.parseOutcomePrices(market);
  }

  /**
   * Find binary (yes/no) markets only
   */
  static filterBinary(markets: GammaMarket[]): GammaMarket[] {
    return markets.filter(market => {
      const outcomes = GammaClient.parseOutcomes(market);
      return outcomes.length === 2;
    });
  }

  /**
   * Filter markets that end within N days
   */
  static filterExpiresWithin(markets: GammaMarket[], days: number): GammaMarket[] {
    const now = Date.now();
    const maxMs = days * 24 * 60 * 60 * 1000;

    return markets.filter(market => {
      if (!market.endDateIso) return false;
      const endTime = new Date(market.endDateIso).getTime();
      const diff = endTime - now;
      return diff > 0 && diff < maxMs;
    });
  }

  /**
   * Search all events by text
   */
  async searchEvents(text: string, limit: number = 20): Promise<GammaEvent[]> {
    const result = await this.gamma.search(text, { limitPerType: limit });
    return result.events;
  }

  /**
   * Check if a market has clear resolution criteria
   * Simple heuristic - longer question description usually means clearer criteria
   */
  static hasClearResolution(market: GammaMarket): boolean {
    // If the question is very short, it's probably ambiguous
    if (market.question.length < 10) return false;
    // Check that it has an end date
    if (!market.endDateIso) return false;
    return true;
  }

  /**
   * Sort markets by liquidity descending
   */
  static sortByLiquidity(markets: GammaMarket[]): GammaMarket[] {
    return [...markets].sort((a, b) => b.liquidityNum - a.liquidityNum);
  }

  /**
   * Sort markets by 24h volume descending
   */
  static sortByVolume(markets: GammaMarket[]): GammaMarket[] {
    return [...markets].sort((a, b) => (b.volume24hr || 0) - (a.volume24hr || 0));
  }
}
