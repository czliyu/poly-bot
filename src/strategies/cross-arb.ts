/**
 * @file Cross-Platform Arbitrage Strategy
 * The same event is traded on multiple prediction market platforms (Polymarket, Kalshi, etc.)
 * Buy the cheaper outcome on one platform and hedge on the other to lock in guaranteed profit.
 *
 * Strategy: 3. Cross-Platform Arbitrage
 */

import { Side } from "@polymarket/clob-client-v2";
import { BaseStrategy } from "./base";
import { CLOBService } from "../clients/clob-client";
import { GammaClient } from "../clients/gamma-client";
import { BankrollManager } from "../risk/bankroll";
import { calculateSlippage } from "../execution/slippage";
import { validateArbitrageTotal } from "../execution/validator";
import { logger } from "../utils/logger";
import type {
  BaseStrategyConfig,
  TradeSignal,
  ExecutionResult,
  UserPosition,
} from "../types/strategy";
import type { OrderBook, GammaMarket } from "../types/api";

export interface CrossArbLeg {
  platform: "polymarket" | "kalshi" | "other";
  outcome: "yes" | "no";
  tokenId?: string;
  price: number;
}

export interface CrossArbOpportunity {
  question: string;
  legs: [CrossArbLeg, CrossArbLeg];
  totalCost: number;
  guaranteedProfit: number;
  profitPercent: number;
}

export interface CrossArbConfig extends BaseStrategyConfig {
  /** Minimum profit per arbitrage in percent */
  minProfitPercent: number;
  /** Minimum guaranteed profit in USD */
  minProfitUsd: number;
  /** Maximum total cost (capital required) per arbitrage */
  maxTotalCost: number;
  /** Only execute when both legs have sufficient liquidity */
  requireFullLiquidity: boolean;
  /** Polymarket only - compare opportunities between Polymarket and other venues */
  otherPlatformApiEndpoint?: string;
}

const DEFAULT_CONFIG: Partial<CrossArbConfig> = {
  minProfitPercent: 5, // 5% minimum
  minProfitUsd: 5, // at least $5 profit
  maxTotalCost: 0.95, // lock profit when total <= 0.95 for $1 payout
  requireFullLiquidity: true,
  maxRiskPerTrade: 1, // can't risk more than this % of bankroll
  autoExecute: true,
};

export class CrossPlatformArbitrageStrategy extends BaseStrategy {
  protected config: CrossArbConfig;
  private gamma: GammaClient;
  private clob: CLOBService;
  private bankroll: BankrollManager;
  private openOpportunities: CrossArbOpportunity[] = [];
  private executedArbs: Map<string, {
    opportunity: CrossArbOpportunity;
    executedAt: number;
    legsFilled: number;
  }> = new Map();
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    config: CrossArbConfig,
    gamma: GammaClient,
    clob: CLOBService,
    bankroll: BankrollManager,
    events?: Partial<{
      onSignal: (signal: TradeSignal) => void;
      onExecution: (result: ExecutionResult) => void;
      onPositionClosed: (position: UserPosition, pnl: number) => void;
      onError: (error: Error) => void;
    }>
  ) {
    super(config, events);
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.gamma = gamma;
    this.clob = clob;
    this.bankroll = bankroll;
  }

  /**
   * Initialize
   */
  async initialize(): Promise<void> {
    await super.initialize();
    logger.info("Cross-platform arbitrage strategy initialized");
    this.setStatus("idle");
  }

  /**
   * Start scanning for opportunities
   */
  async start(): Promise<void> {
    await super.start();

    // Check for opportunities every 5 minutes
    this.checkInterval = setInterval(() => {
      this.scanForOpportunities().catch(error => {
        logger.error({ error }, "Error scanning for arbitrage opportunities");
      });
    }, 5 * 60 * 1000);

    this.setStatus("running");
  }

  /**
   * Stop scanning
   */
  async stop(): Promise<void> {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    await super.stop();
  }

  /**
   * Get open positions - we only hold until settlement
   */
  async getOpenPositions(): Promise<UserPosition[]> {
    // This strategy holds positions on both platforms until settlement
    // We don't track UserPosition here since part is on other platforms
    return [];
  }

  /**
   * Public method to check a specific opportunity manually
   * Verifies the price difference and calculates guaranteed profit
   */
  checkOpportunity(
    polymarketTokenId: string,
    polymarketPrice: number,
    otherPlatformPrice: number,
    otherPlatformIsYes: boolean,
    question: string
  ): {
    valid: boolean;
    opportunity: CrossArbOpportunity | null;
    message: string;
  } {
    // On Polymarket we buy YES at price P. On other platform we buy NO at (1-P_other).
    // Total cost = P + (1 - P_other) = 1 + (P - P_other). If P < P_other → P - P_other < 0 → total < 1 → profit.
    // The reverse is also possible: buy NO on Polymarket, YES on other.

    let legs: [CrossArbLeg, CrossArbLeg];
    let totalCost: number;

    if (otherPlatformIsYes) {
      // Polymarket: NO at price (1 - polymarketPrice)
      // Other: YES at price otherPlatformPrice
      // Total cost = (1 - polymarketPrice) + otherPlatformPrice
      totalCost = (1 - polymarketPrice) + otherPlatformPrice;
      legs = [
        { platform: "polymarket", outcome: "no", tokenId: polymarketTokenId, price: 1 - polymarketPrice },
        { platform: "other", outcome: "yes", price: otherPlatformPrice },
      ];
    } else {
      // Polymarket: YES at price polymarketPrice
      // Other: NO at price (1 - otherPlatformPrice)
      totalCost = polymarketPrice + (1 - otherPlatformPrice);
      legs = [
        { platform: "polymarket", outcome: "yes", tokenId: polymarketTokenId, price: polymarketPrice },
        { platform: "other", outcome: "no", price: 1 - otherPlatformPrice },
      ];
    }

    const guaranteedProfit = 1 - totalCost;
    const profitPercent = (guaranteedProfit / totalCost) * 100;

    const validation = validateArbitrageTotal(
      legs[0].price,
      legs[1].price,
      this.config.maxTotalCost
    );

    if (!validation.valid) {
      return {
        valid: false,
        opportunity: null,
        message: validation.errors[0],
      };
    }

    if (profitPercent < this.config.minProfitPercent) {
      return {
        valid: false,
        opportunity: null,
        message: `Profit ${profitPercent.toFixed(2)}% below minimum ${this.config.minProfitPercent}%`,
      };
    }

    if (guaranteedProfit < this.config.minProfitUsd) {
      return {
        valid: false,
        opportunity: null,
        message: `Profit $${guaranteedProfit.toFixed(2)} below minimum $${this.config.minProfitUsd}`,
      };
    }

    const opportunity: CrossArbOpportunity = {
      question,
      legs,
      totalCost,
      guaranteedProfit,
      profitPercent,
    };

    this.openOpportunities.push(opportunity);

    return {
      valid: true,
      opportunity,
      message: `Found arbitrage: ${profitPercent.toFixed(2)}% ($${guaranteedProfit.toFixed(2)} profit)`,
    };
  }

  /**
   * Execute the Polymarket leg of an arbitrage
   */
  executePolymarketLeg(opportunity: CrossArbOpportunity): TradeSignal | null {
    const polyLeg = opportunity.legs.find(l => l.platform === "polymarket");
    if (!polyLeg || !polyLeg.tokenId) {
      logger.error("No Polymarket leg found or missing token ID");
      return null;
    }

    // Calculate position size - we do 1 share unit per arbitrage (since payout is $1)
    const size = 1;
    const side = polyLeg.outcome === "yes" ? Side.BUY : Side.BUY;

    const cost = polyLeg.outcome === "yes"
      ? polyLeg.price * size
      : (1 - polyLeg.price) * size;

    if (!this.bankroll.canTakeTrade(cost)) {
      logger.info("Insufficient bankroll for arbitrage leg");
      return null;
    }

    const signal: TradeSignal = {
      conditionId: "", // caller must provide
      tokenId: polyLeg.tokenId,
      side,
      expectedPrice: polyLeg.price,
      size,
      maxSlippage: 0.01, // 1% - arbitrage needs tight slippage
      orderType: "Fok", // Fill-or-kill - we don't want partial fills
      reason: `Cross-platform arbitrage: ${opportunity.profitPercent.toFixed(2)}% profit guaranteed`,
      metadata: {
        arbitrage: true,
        opportunity,
      },
    };

    this.bankroll.reserveCapital(cost);
    this.emitSignal(signal);

    return signal;
  }

  /**
   * Scan for opportunities on Polymarket by comparing prices
   * In real implementation, you'd fetch from the other platform's API
   */
  private async scanForOpportunities(): Promise<void> {
    if (this.getStatus() !== "running") return;

    // This requires API access to the other platform (e.g. Kalshi)
    // The framework finds opportunities, user/config provides the other API
    // We just check that we have the endpoint

    if (!this.config.otherPlatformApiEndpoint) {
      // No other platform configured - skip automatic scanning
      return;
    }

    // In a full implementation, we would:
    // 1. Get all active markets from Polymarket matching question text
    // 2. Get the same market from the other platform
    // 3. Compare prices on each outcome
    // 4. Check for arbitrage opportunity
    // 5. Emit signal if found
  }

  /**
   * Record execution of an arbitrage leg
   */
  recordExecution(
    opportunityId: string,
    opportunity: CrossArbOpportunity,
    result: ExecutionResult
  ): void {
    let entry = this.executedArbs.get(opportunityId);
    if (!entry) {
      entry = {
        opportunity,
        executedAt: Date.now(),
        legsFilled: 0,
      };
      this.executedArbs.set(opportunityId, entry);
    }

    if (result.success) {
      entry.legsFilled++;
      logger.info(
        { legsFilled: entry.legsFilled, totalLegs: entry.opportunity.legs.length },
        "Arbitrage leg executed"
      );
    } else {
      logger.warn(
        { error: result.error },
        "Arbitrage leg execution failed"
      );
      // If first leg fails, release capital
      const polyLeg = entry.opportunity.legs.find(l => l.platform === "polymarket");
      if (polyLeg) {
        const cost = polyLeg.outcome === "yes"
          ? polyLeg.price
          : (1 - polyLeg.price);
        this.bankroll.releaseCapital(cost, 0);
      }
    }

    this.emitExecution(result);
  }

  /**
   * When the market resolves, both legs settle for $1 total
   * So we always get $1 back, profit is locked in
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    // Since this is arbitrage, profit is already locked in
    // We just need to release capital and record the result
    logger.info({ conditionId, outcomeIndex }, "Arbitrage market resolved");

    // Find any executed arb for this condition
    for (const [id, entry] of this.executedArbs.entries()) {
      // If both legs are filled, we're done
      if (entry.legsFilled === 2) {
        const totalCost = entry.opportunity.totalCost;
        const profit = 1 - totalCost;
        // Both legs settle, we get $1 total
        // Release the reserved capital plus profit
        this.bankroll.releaseCapital(totalCost, profit);
        this.executedArbs.delete(id);
        logger.info({ profit }, "Arbitrage completed with guaranteed profit");
      }
    }
  }

  /**
   * Get all found opportunities
   */
  getOpportunities(): CrossArbOpportunity[] {
    return [...this.openOpportunities];
  }
}
