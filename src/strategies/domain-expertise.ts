/**
 * @file Domain-Expertise Strategy
 * Trade only in a narrow niche you already understand deeply.
 * Write down your probability estimate before checking market price -
 * only trade if there's a meaningful edge.
 *
 * Strategy: 1. Domain-Expertise Trading
 */

import { Side } from "@polymarket/clob-client-v2";
import { BaseStrategy } from "./base";
import { GammaClient } from "../clients/gamma-client";
import { CLOBService } from "../clients/clob-client";
import { WebSocketClient } from "../clients/ws-client";
import { BankrollManager } from "../risk/bankroll";
import { logger } from "../utils/logger";
import type {
  BaseStrategyConfig,
  StrategyStatus,
  TradeSignal,
  ExecutionResult,
  UserPosition,
  CalibrationRecord,
} from "../types/strategy";
import type { GammaMarket, GammaEvent } from "../types/api";

export interface DomainExpertiseConfig extends BaseStrategyConfig {
  /** Tag/slug for the niche to trade (e.g., "politics", "crypto", "sports") */
  nicheTag: string;
  /** Minimum edge required to trade (your probability - market probability) */
  minEdge: number;
  /** Whether to auto-execute trades when edge is found */
  autoExecute: boolean;
  /** Path to calibration journal file */
  journalPath?: string;
  /** Only trade active markets ending within this many days */
  maxDaysToExpiry: number;
  /** Minimum liquidity required to trade */
  minLiquidity: number;
}

const DEFAULT_CONFIG: Partial<DomainExpertiseConfig> = {
  minEdge: 0.10, // 10% edge minimum
  autoExecute: false,
  maxDaysToExpiry: 30,
  minLiquidity: 1000,
  maxRiskPerTrade: 0.02, // 2% default
};

export class DomainExpertiseStrategy extends BaseStrategy {
  protected config: DomainExpertiseConfig;
  private gamma: GammaClient;
  private clob: CLOBService;
  private ws: WebSocketClient;
  private bankroll: BankrollManager;
  private openPositions: Map<string, UserPosition> = new Map();
  private calibration: CalibrationRecord[] = [];
  private taggedMarkets: GammaMarket[] = [];
  private checkingInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    config: DomainExpertiseConfig,
    gamma: GammaClient,
    clob: CLOBService,
    ws: WebSocketClient,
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
    this.ws = ws;
    this.bankroll = bankroll;
  }

  /**
   * Initialize - find markets in the niche
   */
  async initialize(): Promise<void> {
    await super.initialize();

    try {
      // Find tag by slug
      const tag = await this.gamma.getTagBySlug(this.config.nicheTag);
      if (!tag) {
        logger.warn({ tag: this.config.nicheTag }, "Tag not found, will search by text");
      }

      // Fetch active markets in this niche
      const { markets } = await this.gamma.getMarkets({
        active: true,
        closed: false,
        tagId: tag?.id,
        liquidityNumMin: this.config.minLiquidity,
        limit: 100,
      });

      this.taggedMarkets = markets.filter(market => {
        if (!market.enableOrderBook) return false;
        if (!market.endDateIso) return true;

        // Filter by expiry
        const endDate = new Date(market.endDateIso).getTime();
        const maxMs = this.config.maxDaysToExpiry * 24 * 60 * 60 * 1000;
        return (endDate - Date.now()) < maxMs;
      });

      logger.info(
        { niche: this.config.nicheTag, found: this.taggedMarkets.length },
        "Domain expertise strategy initialized"
      );

      this.setStatus("idle");
    } catch (error) {
      this.emitError(error as Error);
      throw error;
    }
  }

  /**
   * Start scanning for opportunities
   */
  async start(): Promise<void> {
    await super.start();

    // Subscribe to WebSocket updates for all tokens in our markets
    for (const market of this.taggedMarkets) {
      const tokens = GammaClient.parseClobTokenIds(market);
      if (tokens.length > 0) {
        this.ws.subscribeMarket(tokens);
      }
    }

    // Check for opportunities every 5 minutes
    this.checkingInterval = setInterval(() => {
      this.checkForOpportunities().catch(error => {
        logger.error({ error }, "Error checking for opportunities");
      });
    }, 5 * 60 * 1000);

    this.setStatus("running");
  }

  /**
   * Stop scanning
   */
  async stop(): Promise<void> {
    if (this.checkingInterval) {
      clearInterval(this.checkingInterval);
      this.checkingInterval = null;
    }

    // Unsubscribe from WebSocket
    for (const market of this.taggedMarkets) {
      const tokens = GammaClient.parseClobTokenIds(market);
      if (tokens.length > 0) {
        this.ws.unsubscribeMarket(tokens);
      }
    }

    await super.stop();
  }

  /**
   * Get open positions
   */
  async getOpenPositions(): Promise<UserPosition[]> {
    return Array.from(this.openPositions.values());
  }

  /**
   * Check all tracked markets for opportunities
   * You (the operator) provide your probability estimate
   */
  private async checkForOpportunities(): Promise<void> {
    if (this.getStatus() !== "running") return;

    for (const market of this.taggedMarkets) {
      if (!market.active || market.closed) continue;

      const tokens = GammaClient.parseClobTokenIds(market);
      const outcomes = GammaClient.parseOutcomes(market);
      const prices = GammaClient.parseOutcomePrices(market);

      if (tokens.length !== outcomes.length) continue;

      // For each outcome, log current price and wait for user input
      // In manual mode, this outputs info for the human expert
      logger.info(
        {
          question: market.question,
          outcomes: outcomes.map((o, i) => ({
            name: o,
            currentPrice: prices[i],
          })),
        },
        "Opportunity check - ready for your probability estimate"
      );
    }
  }

  /**
   * Evaluate an opportunity with your probability estimate
   * Call this method when you have a probability estimate
   */
  evaluateOpportunity(
    market: GammaMarket,
    outcomeIndex: number,
    yourProbability: number
  ): {
    edge: number;
    shouldTrade: boolean;
    signal: TradeSignal | null;
  } {
    const tokens = GammaClient.parseClobTokenIds(market);
    const prices = GammaClient.parseOutcomePrices(market);
    const tokenId = tokens[outcomeIndex];
    const marketPrice = prices[outcomeIndex];

    const edge = yourProbability - marketPrice;
    const shouldTrade = Math.abs(edge) >= this.config.minEdge;

    // Calculate position size based on edge direction
    const side = edge > 0 ? Side.BUY : Side.SELL;
    const price = marketPrice;
    const size = edge > 0
      ? this.bankroll.calculatePositionSize(price, this.config.maxRiskPerTrade)
      : this.bankroll.calculatePositionSizeNo(price, this.config.maxRiskPerTrade);

    if (size <= 0) {
      logger.info("Insufficient bankroll for position");
      return { edge, shouldTrade: false, signal: null };
    }

    const signal: TradeSignal = {
      conditionId: market.conditionId,
      tokenId,
      side,
      expectedPrice: price,
      size,
      maxSlippage: 0.02, // 2% default
      orderType: "Gtc",
      reason: `Domain expertise edge: ${(edge * 100).toFixed(1)}% (you=${(yourProbability * 100).toFixed(1)}%, market=${(marketPrice * 100).toFixed(1)}%)`,
      metadata: {
        negRisk: market.negRisk,
        yourProbability,
        marketPrice,
      },
    };

    if (shouldTrade && this.config.autoExecute) {
      this.emitSignal(signal);
    } else if (shouldTrade) {
      logger.info(signal, "Trade signal emitted (manual mode)");
    }

    // Record for calibration
    this.calibration.push({
      timestamp: Date.now(),
      estimatedProbability: yourProbability,
      marketProbabilityAtTime: marketPrice,
      outcome: false, // will be updated when resolved
      resolved: false,
    });

    return { edge, shouldTrade, signal };
  }

  /**
   * Record a completed position
   */
  recordClosedPosition(position: UserPosition, pnl: number): void {
    this.openPositions.delete(position.conditionId);

    // Update calibration
    const ourEstimate = position.outcomeIndex !== undefined
      ? this.calibration.find(
          c => !c.resolved && Math.abs(c.estimatedProbability - (position.outcomeIndex ? 1 : 0)) < 0.5
        )
      : undefined;

    if (ourEstimate) {
      ourEstimate.resolved = true;
      ourEstimate.outcome = pnl > 0;
    }

    this.emitPositionClosed(position, pnl);
  }

  /**
   * Get calibration statistics
   */
  getCalibrationStats(): {
    total: number;
    resolved: number;
    accuracy: number;
  } {
    const resolved = this.calibration.filter(c => c.resolved);
    const accurate = resolved.filter(
      c => (c.estimatedProbability >= 0.5) === c.outcome
    );

    return {
      total: this.calibration.length,
      resolved: resolved.length,
      accuracy: resolved.length > 0 ? accurate.length / resolved.length : 0,
    };
  }

  /**
   * Handle market resolution
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    const position = this.openPositions.get(conditionId);
    if (!position) return;

    // Our position is YES on outcomeIndex - if it matches, we win
    const won = position.outcomeIndex === outcomeIndex;
    // Calculate PnL (simplified)
    const pnl = won
      ? position.size * (1 - position.avgPrice)
      : -position.size * position.avgPrice;

    this.recordClosedPosition(position, pnl);
    // Update bankroll
    const cost = position.size * position.avgPrice;
    this.bankroll.releaseCapital(cost, pnl);

    logger.info(
      { conditionId, outcomeIndex, won, pnl },
      "Market resolved, position closed"
    );
  }
}
