/**
 * @file Risk Limits - position and frequency limits
 */

export interface RiskLimitsConfig {
  /** Maximum number of trades per day */
  maxDailyTrades: number;
  /** Maximum open positions at any time */
  maxOpenPositions: number;
  /** Maximum cumulative exposure to a single tag/category (% of bankroll) */
  maxCategoryExposure: number;
  /** Minimum time between trades in ms */
  minTimeBetweenTrades: number;
}

export class RiskLimits {
  private config: RiskLimitsConfig;
  private dailyTrades: number = 0;
  private openPositions: number = 0;
  private categoryExposure: Map<string, number> = new Map();
  private lastTradeTime: number = 0;

  constructor(config: RiskLimitsConfig) {
    this.config = config;
  }

  /**
   * Check if trade is allowed under all limits
   */
  canTrade(
    category: string,
    exposureUsd: number,
    currentOpenPositions: number
  ): { allowed: boolean; reason?: string } {
    // Check daily limit
    if (this.dailyTrades >= this.config.maxDailyTrades) {
      return { allowed: false, reason: `Daily trade limit ${this.config.maxDailyTrades} reached` };
    }

    // Check open positions limit
    if (currentOpenPositions >= this.config.maxOpenPositions) {
      return { allowed: false, reason: `Maximum open positions ${this.config.maxOpenPositions} reached` };
    }

    // Check cooldown
    const now = Date.now();
    if (this.lastTradeTime > 0 && (now - this.lastTradeTime) < this.config.minTimeBetweenTrades) {
      return { allowed: false, reason: `Minimum time between trades not elapsed` };
    }

    // Check category exposure
    const currentCategoryExposure = this.categoryExposure.get(category) || 0;
    const newCategoryExposure = currentCategoryExposure + exposureUsd;
    if (newCategoryExposure > this.config.maxCategoryExposure) {
      return {
        allowed: false,
        reason: `Category exposure ${newCategoryExposure} exceeds limit ${this.config.maxCategoryExposure}`,
      };
    }

    return { allowed: true };
  }

  /**
   * Record a trade
   */
  recordTrade(category: string, exposureUsd: number): void {
    this.dailyTrades++;
    this.openPositions++;
    this.lastTradeTime = Date.now();

    const current = this.categoryExposure.get(category) || 0;
    this.categoryExposure.set(category, current + exposureUsd);
  }

  /**
   * Record a position closed
   */
  recordPositionClosed(category: string, exposureUsd: number): void {
    this.openPositions--;

    const current = this.categoryExposure.get(category) || 0;
    this.categoryExposure.set(category, Math.max(0, current - exposureUsd));
  }

  /**
   * Reset daily counters
   */
  resetDaily(): void {
    this.dailyTrades = 0;
    // Don't reset category exposure or open positions - those persist across days
  }

  /**
   * Get current daily trades
   */
  getDailyTrades(): number {
    return this.dailyTrades;
  }

  /**
   * Get current open positions count
   */
  getOpenPositions(): number {
    return this.openPositions;
  }

  /**
   * Get exposure for a category
   */
  getCategoryExposure(category: string): number {
    return this.categoryExposure.get(category) || 0;
  }
}
