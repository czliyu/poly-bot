/**
 * @file Circuit Breaker - stops trading after certain conditions are met
 * Prevents cascading losses from bad runs
 */

export interface CircuitBreakerConfig {
  /** Stop trading if cumulative loss exceeds this % of starting bankroll */
  maxDrawdownPercent: number;
  /** Stop trading after this many consecutive losing trades */
  maxConsecutiveLosses: number;
  /** Pause trading for this many ms after circuit breaker triggers */
  coolDownPeriodMs: number;
}

export type CircuitBreakerState = "ok" | "triggered" | "cooling_down";

export class CircuitBreaker {
  private config: CircuitBreakerConfig;
  private startingBankroll: number;
  private currentDrawdown: number = 0;
  private consecutiveLosses: number = 0;
  private state: CircuitBreakerState = "ok";
  private triggeredAt: number = 0;

  constructor(config: CircuitBreakerConfig, startingBankroll: number) {
    this.config = config;
    this.startingBankroll = startingBankroll;
  }

  /**
   * Get current state
   */
  getState(): CircuitBreakerState {
    // Check if cool down has elapsed
    if (this.state === "cooling_down") {
      const now = Date.now();
      if (now - this.triggeredAt >= this.config.coolDownPeriodMs) {
        this.state = "ok";
        this.consecutiveLosses = 0;
      }
    }
    return this.state;
  }

  /**
   * Check if trading is allowed
   */
  canTrade(): boolean {
    return this.getState() === "ok";
  }

  /**
   * Record a trade result
   */
  recordResult(wasProfit: boolean, currentBankroll: number): void {
    if (wasProfit) {
      this.consecutiveLosses = 0;
    } else {
      this.consecutiveLosses++;
    }

    // Calculate drawdown
    this.currentDrawdown = 1 - (currentBankroll / this.startingBankroll);

    // Check conditions
    this.checkConditions();
  }

  /**
   * Force trigger the circuit breaker
   */
  trigger(): void {
    this.state = "triggered";
    this.triggeredAt = Date.now();
    // Switch to cooling down after logging
    setTimeout(() => {
      this.state = "cooling_down";
    }, 0);
  }

  /**
   * Check if we've hit any trigger conditions
   */
  private checkConditions(): void {
    if (this.state !== "ok") {
      return;
    }

    // Check consecutive losses
    if (this.consecutiveLosses >= this.config.maxConsecutiveLosses) {
      this.trigger();
      return;
    }

    // Check drawdown
    if (this.currentDrawdown * 100 >= this.config.maxDrawdownPercent) {
      this.trigger();
      return;
    }
  }

  /**
   * Reset after a cool down period
   */
  reset(startingBankroll: number): void {
    this.startingBankroll = startingBankroll;
    this.currentDrawdown = 0;
    this.consecutiveLosses = 0;
    this.state = "ok";
    this.triggeredAt = 0;
  }

  /**
   * Get current drawdown percentage
   */
  getCurrentDrawdownPercent(): number {
    return this.currentDrawdown * 100;
  }

  /**
   * Get current consecutive losses
   */
  getConsecutiveLosses(): number {
    return this.consecutiveLosses;
  }

  /**
   * Time remaining in cool down in ms
   */
  getCoolDownRemainingMs(): number {
    if (this.state !== "cooling_down") {
      return 0;
    }
    const elapsed = Date.now() - this.triggeredAt;
    return Math.max(0, this.config.coolDownPeriodMs - elapsed);
  }
}
