/**
 * @file Bankroll Management - handles position sizing based on available capital
 * Implements the 1-5% rule from beginner strategy guides
 */

export interface BankrollConfig {
  /** Total starting capital in USD */
  totalBankroll: number;
  /** Maximum % of bankroll to risk per trade (0-1) - default 0.02 = 2% */
  maxRiskPerTrade: number;
  /** Maximum % of bankroll in any single market */
  maxExposurePerMarket: number;
  /** Stop loss: stop trading if daily loss exceeds this % */
  dailyStopLossPercent: number;
}

export interface BankrollState {
  totalBankroll: number;
  availableBankroll: number;
  lockedBankroll: number;
  dailyPnl: number;
  totalTradesToday: number;
  winningTradesToday: number;
}

export class BankrollManager {
  private config: BankrollConfig;
  private state: BankrollState;

  constructor(config: BankrollConfig) {
    this.config = config;
    this.state = {
      totalBankroll: config.totalBankroll,
      availableBankroll: config.totalBankroll,
      lockedBankroll: 0,
      dailyPnl: 0,
      totalTradesToday: 0,
      winningTradesToday: 0,
    };
  }

  /**
   * Get current state
   */
  getState(): BankrollState {
    return { ...this.state };
  }

  /**
   * Calculate appropriate position size in shares based on risk rules
   * @param price Entry price
   * @returns Maximum position size in shares
   */
  calculatePositionSize(price: number, maxRiskOverride?: number): number {
    const maxRisk = maxRiskOverride || this.config.maxRiskPerTrade;
    const riskAmount = this.state.availableBankroll * maxRisk;

    // For a YES token, your cost is price per share
    // For a NO token, your cost is (1 - price) per share
    // We just calculate based on your outlay - caller needs to account for which side
    const costPerShare = price;
    if (costPerShare <= 0) {
      return 0;
    }

    return Math.floor(riskAmount / costPerShare);
  }

  /**
   * Calculate position size for NO position
   */
  calculatePositionSizeNo(price: number, maxRiskOverride?: number): number {
    const maxRisk = maxRiskOverride || this.config.maxRiskPerTrade;
    const riskAmount = this.state.availableBankroll * maxRisk;

    // NO token costs (1 - price) per share
    const costPerShare = 1 - price;
    if (costPerShare <= 0) {
      return 0;
    }

    return Math.floor(riskAmount / costPerShare);
  }

  /**
   * Check if we can take this trade based on exposure rules
   */
  canTakeTrade(cost: number): boolean {
    // Check if we have enough available capital
    if (cost > this.state.availableBankroll) {
      return false;
    }

    // Check if this would exceed max exposure per market
    const newLocked = this.state.lockedBankroll + cost;
    const exposurePercent = newLocked / this.state.totalBankroll;
    if (exposurePercent > this.config.maxExposurePerMarket) {
      return false;
    }

    // Check daily stop loss
    if (this.state.dailyPnl <= -this.dailyStopLossAmount()) {
      return false;
    }

    return true;
  }

  /**
   * Reserve capital for an open position
   */
  reserveCapital(cost: number): void {
    this.state.availableBankroll -= cost;
    this.state.lockedBankroll += cost;
    this.state.totalTradesToday++;
  }

  /**
   * Release capital after position is closed
   */
  releaseCapital(cost: number, pnl: number): void {
    this.state.availableBankroll += cost + pnl;
    this.state.lockedBankroll -= cost;
    this.state.dailyPnl += pnl;
    this.state.totalBankroll += pnl;
    if (pnl > 0) {
      this.state.winningTradesToday++;
    }
  }

  /**
   * Reset daily statistics (call at start of each day)
   */
  resetDaily(): void {
    this.state.dailyPnl = 0;
    this.state.totalTradesToday = 0;
    this.state.winningTradesToday = 0;
  }

  /**
   * Check if we've hit the daily stop loss
   */
  isDailyStopLossHit(): boolean {
    return this.state.dailyPnl <= -this.dailyStopLossAmount();
  }

  /**
   * Calculate daily stop loss amount in USD
   */
  private dailyStopLossAmount(): number {
    return this.state.totalBankroll * this.config.dailyStopLossPercent;
  }

  /**
   * Get current win rate today
   */
  getDailyWinRate(): number {
    if (this.state.totalTradesToday === 0) {
      return 0;
    }
    return this.state.winningTradesToday / this.state.totalTradesToday;
  }

  /**
   * Update total bankroll (e.g. after deposit/withdrawal)
   */
  updateTotalBankroll(newTotal: number): void {
    const diff = newTotal - this.state.totalBankroll;
    this.state.totalBankroll = newTotal;
    this.state.availableBankroll += diff;
  }
}
