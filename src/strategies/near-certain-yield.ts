/**
 * @file Near-Certain Yield ("Obvious NO") Strategy
 * Buy "NO" at 97-98¢ for extremely unlikely outcomes. Collect $1 at resolution for ~2-3% return per trade.
 *
 * RISK: At 98¢, you risk 98¢ to win 2¢. One loss wipes out ~49 winning trades.
 * Only trade short-dated markets with completely clear resolution criteria.
 * Diversify across many uncorrelated events.
 *
 * Strategy: 5. Near-Certain Yield ("Obvious NO")
 */

import { Side } from "@polymarket/clob-client-v2";
import { BaseStrategy } from "./base";
import { GammaClient } from "../clients/gamma-client";
import { CLOBService } from "../clients/clob-client";
import { BankrollManager } from "../risk/bankroll";
import { logger } from "../utils/logger";
import type {
  BaseStrategyConfig,
  TradeSignal,
  ExecutionResult,
  UserPosition,
} from "../types/strategy";
import type { GammaMarket } from "../types/api";

export interface NearCertainYieldConfig extends BaseStrategyConfig {
  /** Minimum price for NO (max price we'll pay) */
  maxPrice: number;
  /** Minimum price for NO (we want it this low or lower for higher yield) */
  targetPrice: number;
  /** Only trade markets that resolve within this many days */
  maxDaysToResolution: number;
  /** Maximum % of bankroll in any single trade */
  maxPerTrade: number;
  /** Minimum number of uncorrelated positions before hitting max per trade */
  minPositionsForMax: number;
  /** Only trade if resolution criteria is completely unambiguous */
  requireClearResolution: boolean;
}

const DEFAULT_CONFIG: Partial<NearCertainYieldConfig> = {
  maxPrice: 0.98, // Buy NO at <= 98¢
  targetPrice: 0.97, // Target 97¢ for ~3%
  maxDaysToResolution: 7, // Resolve within a week
  maxPerTrade: 0.02, // 2% max per trade
  minPositionsForMax: 10, // Need 10 positions before using full 2%
  requireClearResolution: true,
  autoExecute: true,
};

export class NearCertainYieldStrategy extends BaseStrategy {
  protected config: NearCertainYieldConfig;
  private gamma: GammaClient;
  private clob: CLOBService;
  private bankroll: BankrollManager;
  private openPositions: Map<string, {
    market: GammaMarket;
    position: UserPosition;
    entryPrice: number;
    enteredAt: number;
  }> = new Map();
  private candidateMarkets: GammaMarket[] = [];
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    config: NearCertainYieldConfig,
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
    await this.scanForCandidates();
    logger.info(
      { found: this.candidateMarkets.length },
      "Near-certain yield strategy initialized"
    );
    this.setStatus("idle");
  }

  /**
   * Start scanning
   */
  async start(): Promise<void> {
    await super.start();

    // Scan for new candidates daily
    this.checkInterval = setInterval(() => {
      this.scanForCandidates().catch(error => {
        logger.error({ error }, "Error scanning for near-certain yield candidates");
      });
    }, 24 * 60 * 60 * 1000);

    // Check current candidates for entry opportunities
    this.checkCandidatesForEntry();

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
   * Get open positions
   */
  async getOpenPositions(): Promise<UserPosition[]> {
    return Array.from(this.openPositions.values()).map(v => v.position);
  }

  /**
   * Scan for candidate markets matching our criteria
   */
  private async scanForCandidates(): Promise<void> {
    const { markets } = await this.gamma.getMarkets({
      active: true,
      closed: false,
      limit: 100,
    });

    // Filter candidates
    const newCandidates = markets.filter(market => {
      // Must be binary (two outcomes)
      const outcomes = GammaClient.parseOutcomes(market);
      if (outcomes.length !== 2) return false;

      // Must resolve soon
      if (!market.endDateIso) return false;
      const endDate = new Date(market.endDateIso).getTime();
      const daysToEnd = (endDate - Date.now()) / (24 * 60 * 60 * 1000);
      if (daysToEnd > this.config.maxDaysToResolution) return false;
      if (daysToEnd < 0) return false; // already expired

      // Check current prices - we want a very high price on NO
      const prices = GammaClient.parseOutcomePrices(market);
      if (prices.length !== 2) return false;

      // Typically the NO outcome will be index 1 for binary "Will X happen?"
      // The unlikely outcome is YES, so NO is very high
      const noPrice = Math.max(...prices);
      if (noPrice > this.config.maxPrice) return false;
      // We want it at least this high to get yield
      if (noPrice < 0.90) return false;

      return true;
    });

    // Merge with existing candidates, removing duplicates
    const existingIds = new Set(this.candidateMarkets.map(m => m.id));
    newCandidates.forEach(m => {
      if (!existingIds.has(m.id)) {
        this.candidateMarkets.push(m);
      }
    });

    logger.info(
      { scanned: markets.length, newCandidates: newCandidates.length },
      "Candidate scan complete"
    );
  }

  /**
   * Check candidates for entry opportunities
   */
  private checkCandidatesForEntry(): void {
    for (const market of this.candidateMarkets) {
      if (this.openPositions.has(market.conditionId)) continue;

      const tokens = GammaClient.parseClobTokenIds(market);
      const prices = GammaClient.parseOutcomePrices(market);
      const outcomes = GammaClient.parseOutcomes(market);

      // Find the NO token with price in our target range
      for (let i = 0; i < tokens.length; i++) {
        const price = prices[i];
        if (price <= this.config.maxPrice && price >= this.config.targetPrice) {
          // This is our candidate - NO at good price
          this.evaluateCandidate(market, tokens[i], price, i);
        }
      }
    }
  }

  /**
   * Evaluate a candidate and emit signal if good
   */
  private evaluateCandidate(
    market: GammaMarket,
    tokenId: string,
    price: number,
    outcomeIndex: number
  ): void {
    // Calculate expected return - (1 - price) is our profit
    const expectedReturnPercent = (1 - price) / price * 100;

    // Calculate position size based on number of existing positions
    let riskPercent = this.config.maxPerTrade;
    if (this.openPositions.size < this.config.minPositionsForMax) {
      // Diversify more slowly when we have few positions
      riskPercent = this.config.maxPerTrade * (this.openPositions.size + 1) / this.config.minPositionsForMax;
    }

    // For NO at price P, your cost is (1 - P) per share
    const costPerShare = 1 - price;
    const bankroll = this.bankroll.getState().availableBankroll;
    const maxSize = Math.floor((riskPercent * bankroll) / costPerShare);

    if (maxSize <= 0) {
      logger.info(
        { question: market.question, price },
        "Insufficient bankroll for near-certain yield position"
      );
      return;
    }

    // Check we can take this trade
    const totalCost = maxSize * costPerShare;
    if (!this.bankroll.canTakeTrade(totalCost)) {
      logger.info("Bankroll risk limit exceeded - skipping");
      return;
    }

    const signal: TradeSignal = {
      conditionId: market.conditionId,
      tokenId,
      side: Side.BUY,
      expectedPrice: price,
      size: maxSize,
      maxSlippage: 0.005, // 0.5% - very tight since price is already extreme
      orderType: "Gtc",
      reason: `Near-certain NO yield: ${expectedReturnPercent.toFixed(2)}% expected return, price ${price.toFixed(3)}`,
      metadata: {
        nearCertainYield: true,
        expectedReturnPercent,
        outcomeIndex,
        negRisk: market.negRisk,
      },
    };

    this.bankroll.reserveCapital(totalCost);
    this.candidateMarkets = this.candidateMarkets.filter(m => m.id !== market.id);

    logger.info(
      { question: market.question, expectedReturnPercent, size: maxSize },
      "Near-certain yield opportunity found"
    );

    this.emitSignal(signal);
  }

  /**
   * Record executed position
   */
  recordExecutedPosition(
    market: GammaMarket,
    position: UserPosition,
    execution: ExecutionResult
  ): void {
    if (execution.success) {
      this.openPositions.set(position.conditionId, {
        market,
        position,
        entryPrice: execution.actualPrice || position.avgPrice,
        enteredAt: Date.now(),
      });
    } else {
      // Release capital if execution failed
      const costPerShare = 1 - (execution.actualPrice || position.avgPrice);
      const totalCost = position.size * costPerShare;
      this.bankroll.releaseCapital(totalCost, 0);
    }

    this.emitExecution(execution);
  }

  /**
   * Handle market resolution
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    const entry = this.openPositions.get(conditionId);
    if (!entry) return;

    // We own NO on outcomeIndex - we win if outcome is NOT this index
    const won = outcomeIndex !== entry.position.outcomeIndex;
    // If we win: our NO token redeems for $1, cost was (1 - entryPrice) * size
    // Profit = size * 1 - size * (1 - entryPrice) = size * entryPrice
    // If we lose: our NO token is worthless, we lose our cost = size * (1 - entryPrice)

    const costPerShare = 1 - entry.entryPrice;
    const totalCost = entry.position.size * costPerShare;
    const pnl = won ? entry.position.size * entry.entryPrice : -totalCost;

    this.openPositions.delete(conditionId);
    this.bankroll.releaseCapital(totalCost, pnl);

    this.emitPositionClosed(entry.position, pnl);

    if (won) {
      logger.info(
        { conditionId, profit: pnl.toFixed(2) },
        "Near-certain yield position won"
      );
    } else {
      logger.error(
        { conditionId, loss: pnl.toFixed(2) },
        "Black swan - near-certain position lost"
      );
    }
  }

  /**
   * Get current portfolio statistics
   */
  getPortfolioStats(): {
    openPositions: number;
    totalCapitalDeployed: number;
    expectedAnnualYield: number;
  } {
    let totalCapitalDeployed = 0;
    let totalExpectedReturn = 0;

    for (const { entryPrice, position } of this.openPositions.values()) {
      const costPerShare = 1 - entryPrice;
      totalCapitalDeployed += position.size * costPerShare;
      totalExpectedReturn += position.size * entryPrice; // expected profit
    }

    // Very rough annual yield estimate assuming average holding period 3.5 days
    const avgDaysHolding = this.config.maxDaysToResolution / 2;
    const tradesPerYear = 365 / avgDaysHolding;
    const currentYieldPerTrade = totalCapitalDeployed > 0
      ? totalExpectedReturn / totalCapitalDeployed
      : 0;
    const expectedAnnualYield = currentYieldPerTrade * tradesPerYear * 100;

    return {
      openPositions: this.openPositions.size,
      totalCapitalDeployed,
      expectedAnnualYield,
    };
  }

  /**
   * Get current candidate markets waiting for price drop
   */
  getCandidateMarkets(): GammaMarket[] {
    return [...this.candidateMarkets];
  }
}
