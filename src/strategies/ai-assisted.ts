/**
 * @file News & AI-Assisted Trading Strategy
 * Large language models help process more information faster:
 * - summarizing resolution criteria
 * - pulling historical base rates
 * - flagging markets that haven't priced in new news
 *
 * RULE: Use AI as an analyst to structure your probability estimate,
 * NOT as an automatic trading trigger. Always verify AI claims.
 *
 * Strategy: 4. News & AI-Assisted Trading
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
  CalibrationRecord,
} from "../types/strategy";
import type { GammaMarket, GammaEvent } from "../types/api";

export interface AIAnalysis {
  /** Summarized resolution criteria */
  resolutionSummary: string;
  /** Does the resolution criteria look unambiguous? */
  resolutionIsClear: boolean;
  /** Historical base rate for this type of event */
  baseRate?: number;
  /** Has new news happened that hasn't been priced in? */
  hasUnpricedNews: boolean;
  /** What's the AI's probability estimate */
  aiProbability: number;
  /** Key bullet points the AI identified */
  keyPoints: string[];
  /** Any hallucinations or questionable claims that need verification */
  needsVerification: string[];
}

export interface AIAssistedConfig extends BaseStrategyConfig {
  /** Tags/categories to monitor */
  tags: string[];
  /** Minimum edge after AI analysis */
  minEdge: number;
  /** Only process markets with liquidity above this */
  minLiquidity: number;
  /** Maximum number of open positions */
  maxOpenPositions: number;
  /** Whether to auto-execute when AI finds an edge */
  autoExecute: boolean;
}

const DEFAULT_CONFIG: Partial<AIAssistedConfig> = {
  minEdge: 0.08,
  minLiquidity: 500,
  maxOpenPositions: 10,
  autoExecute: false,
  maxRiskPerTrade: 0.02,
};

export class AIAssistedStrategy extends BaseStrategy {
  protected config: AIAssistedConfig;
  private gamma: GammaClient;
  private clob: CLOBService;
  private bankroll: BankrollManager;
  private bankrollManager: BankrollManager;
  private openPositions: Map<string, UserPosition> = new Map();
  private calibration: CalibrationRecord[] = [];
  private pendingAnalyses: Map<string, GammaMarket> = new Map();
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    config: AIAssistedConfig,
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
    this.bankrollManager = bankroll;
  }

  /**
   * Initialize
   */
  async initialize(): Promise<void> {
    await super.initialize();
    logger.info(
      { tags: this.config.tags },
      "AI-assisted trading strategy initialized"
    );
    this.setStatus("idle");
  }

  /**
   * Start monitoring
   */
  async start(): Promise<void> {
    await super.start();

    // Check for new markets every hour
    this.checkInterval = setInterval(() => {
      this.findNewMarkets().catch(error => {
        logger.error({ error }, "Error finding new markets for AI analysis");
      });
    }, 60 * 60 * 1000);

    this.setStatus("running");
  }

  /**
   * Stop monitoring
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
    return Array.from(this.openPositions.values());
  }

  /**
   * Find new markets in monitored tags
   */
  private async findNewMarkets(): Promise<void> {
    if (this.openPositions.size >= this.config.maxOpenPositions) {
      return;
    }

    for (const tagSlug of this.config.tags) {
      try {
        const { events } = await this.gamma.getEvents({
          tagSlug,
          active: true,
          closed: false,
          liquidityMin: this.config.minLiquidity,
          limit: 20,
        });

        for (const event of events) {
          for (const market of event.markets) {
            if (!market.enableOrderBook) continue;
            if (this.pendingAnalyses.has(market.id)) continue;
            if (this.openPositions.has(market.conditionId)) continue;

            // Add to pending for AI analysis
            this.pendingAnalyses.set(market.id, market);
            logger.info(
              { question: market.question, id: market.id },
              "New market found, ready for AI analysis"
            );
            // The AI analyst (human or LLM) needs to process this
            // The framework provides the structure, caller does the analysis
          }
        }
      } catch (error) {
        logger.error({ error, tag: tagSlug }, "Error fetching markets for tag");
      }
    }
  }

  /**
   * Submit AI analysis for a pending market and evaluate opportunity
   */
  submitAnalysis(marketId: string, analysis: AIAnalysis): TradeSignal | null {
    const market = this.pendingAnalyses.get(marketId);
    if (!market) {
      logger.warn({ marketId }, "No pending analysis for this market");
      return null;
    }

    // If resolution is not clear, don't trade
    if (!analysis.resolutionIsClear) {
      logger.info({ question: market.question }, "Skipping - resolution criteria unclear");
      this.pendingAnalyses.delete(marketId);
      return null;
    }

    // If there are points needing verification, skip for now
    if (analysis.needsVerification.length > 0) {
      logger.info(
        { needsVerification: analysis.needsVerification },
        "Waiting for verification before trading"
      );
      return null;
    }

    const tokens = GammaClient.parseClobTokenIds(market);
    const currentPrices = GammaClient.parseOutcomePrices(market);
    const outcomes = GammaClient.parseOutcomes(market);

    // We find the outcome where AI probability > market price by edge >= minEdge
    for (let i = 0; i < outcomes.length; i++) {
      const tokenId = tokens[i];
      const currentPrice = currentPrices[i];
      const edge = analysis.aiProbability - currentPrice;

      if (Math.abs(edge) < this.config.minEdge) continue;

      const side = edge > 0 ? Side.BUY : Side.SELL;
      const price = currentPrice;
      const size = edge > 0
        ? this.bankrollManager.calculatePositionSize(price, this.config.maxRiskPerTrade)
        : this.bankrollManager.calculatePositionSizeNo(price, this.config.maxRiskPerTrade);

      if (size <= 0) {
        logger.info("Insufficient bankroll for position");
        continue;
      }

      const signal: TradeSignal = {
        conditionId: market.conditionId,
        tokenId,
        side,
        expectedPrice: price,
        size,
        maxSlippage: 0.02,
        orderType: "Gtc",
        reason: `AI-assisted edge: ${(edge * 100).toFixed(1)}% - ${analysis.resolutionSummary.slice(0, 100)}...`,
        metadata: {
          aiAnalysis: analysis,
          edge,
          negRisk: market.negRisk,
        },
      };

      // Record for calibration
      this.calibration.push({
        timestamp: Date.now(),
        estimatedProbability: analysis.aiProbability,
        marketProbabilityAtTime: currentPrice,
        resolved: false,
        outcome: false,
      });

      this.pendingAnalyses.delete(marketId);

      if (this.config.autoExecute) {
        this.emitSignal(signal);
      } else {
        logger.info(signal, "AI trading signal ready (manual mode)");
      }

      return signal;
    }

    // No edge found
    this.pendingAnalyses.delete(marketId);
    return null;
  }

  /**
   * Get list of pending markets needing analysis
   */
  getPendingAnalyses(): GammaMarket[] {
    return Array.from(this.pendingAnalyses.values());
  }

  /**
   * Record executed position
   */
  recordExecutedPosition(position: UserPosition, execution: ExecutionResult): void {
    if (execution.success) {
      this.openPositions.set(position.conditionId, position);
      const cost = position.size * position.avgPrice;
      this.bankroll.reserveCapital(cost);
    }
    this.emitExecution(execution);
  }

  /**
   * Handle market resolution
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    const position = this.openPositions.get(conditionId);
    if (!position) return;

    const won = position.outcomeIndex === outcomeIndex;
    const pnl = won
      ? position.size * (1 - position.avgPrice)
      : -position.size * position.avgPrice;

    this.openPositions.delete(conditionId);
    const cost = position.size * position.avgPrice;
    this.bankroll.releaseCapital(cost, pnl);

    // Update calibration
    if (position.outcomeIndex !== undefined) {
      const expectedProb = position.avgPrice; // This is approximately our expected price
      const record = this.calibration.find(
        c => !c.resolved && Math.abs(c.estimatedProbability - expectedProb) < 0.1
      );
      if (record) {
        record.resolved = true;
        record.outcome = won;
      }
    }

    this.emitPositionClosed(position, pnl);
    logger.info(
      { conditionId, outcomeIndex, won, pnl },
      "AI-assisted position resolved"
    );
  }

  /**
   * Get calibration accuracy
   */
  getCalibrationAccuracy(): {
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
}
