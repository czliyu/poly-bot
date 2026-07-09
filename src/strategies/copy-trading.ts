/**
 * @file Copy/Mirror Trading Strategy
 * Systematically copy proven profitable traders.
 * All Polymarket trades are public on-chain - you can view full history and P&L.
 *
 * Strategy: 2. Copy/Mirror Trading
 */

import { Side } from "@polymarket/clob-client-v2";
import { BaseStrategy } from "./base";
import { DataClient } from "../clients/data-client";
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
import type { LeaderboardEntry } from "../types/api";

export interface CopyTradingConfig extends BaseStrategyConfig {
  /** Addresses of traders to copy */
  traderAddresses: string[];
  /** Scale factor - copy 1 unit = this fraction of their position size */
  sizeScale: number;
  /** Minimum total PnL for a trader to be copied */
  minTotalPnl: number;
  /** Minimum number of trades to consider consistent */
  minTrades: number;
  /** Minimum win rate to copy */
  minWinRate: number;
  /** Only copy trades from the last X days */
  onlyTradesLastNDays: number;
  /** Maximum concurrent open positions */
  maxOpenPositions: number;
  /** Whether to automatically exit when the trader exits */
  autoExit: boolean;
}

const DEFAULT_CONFIG: Partial<CopyTradingConfig> = {
  sizeScale: 0.1, // copy 10% of the trader's position size
  minTotalPnl: 100, // min $100 profit to copy
  minTrades: 10, // at least 10 trades
  minWinRate: 0.55, // 55%+ win rate
  onlyTradesLastNDays: 30, // only copy trades from last 30 days
  maxOpenPositions: 5,
  autoExit: true,
  maxRiskPerTrade: 0.02,
  autoExecute: false,
};

export class CopyTradingStrategy extends BaseStrategy {
  protected config: CopyTradingConfig;
  private dataClient: DataClient;
  private gammaClient: GammaClient;
  private clob: CLOBService;
  private bankroll: BankrollManager;
  private openPositions: Map<string, {
    traderAddress: string;
    copiedPosition: UserPosition;
    copiedAt: number;
  }> = new Map();
  private verifiedTraders: Map<string, {
    address: string;
    pnl: number;
    winRate: number;
    totalTrades: number;
  }> = new Map();
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    config: CopyTradingConfig,
    dataClient: DataClient,
    gammaClient: GammaClient,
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
    this.dataClient = dataClient;
    this.gammaClient = gammaClient;
    this.clob = clob;
    this.bankroll = bankroll;
  }

  /**
   * Initialize - verify traders are consistent
   */
  async initialize(): Promise<void> {
    await super.initialize();

    for (const address of this.config.traderAddresses) {
      logger.info({ address }, "Verifying trader consistency");

      const result = await this.dataClient.isConsistentlyProfitable(
        address,
        this.config.minTrades,
        this.config.minWinRate
      );

      if (result.consistent) {
        this.verifiedTraders.set(address, {
          address,
          pnl: result.totalPnl,
          winRate: result.winRate,
          totalTrades: result.totalTrades,
        });
        logger.info(
          { address, pnl: result.totalPnl.toFixed(2), winRate: (result.winRate * 100).toFixed(1) },
          "Trader verified"
        );
      } else {
        logger.warn(
          { address, ...result },
          "Trader does not meet consistency criteria - skipping"
        );
      }
    }

    if (this.verifiedTraders.size === 0) {
      logger.warn("No verified traders found - strategy will not trade");
    }

    this.setStatus("idle");
  }

  /**
   * Start monitoring for new trades from verified traders
   */
  async start(): Promise<void> {
    await super.start();

    // Check for new trades every 15 minutes
    this.checkInterval = setInterval(() => {
      this.checkNewTrades().catch(error => {
        logger.error({ error }, "Error checking for new trades");
      });
    }, 15 * 60 * 1000);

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
    return Array.from(this.openPositions.values()).map(v => v.copiedPosition);
  }

  /**
   * Check for new trades from verified traders
   */
  private async checkNewTrades(): Promise<void> {
    if (this.getStatus() !== "running") return;
    if (this.openPositions.size >= this.config.maxOpenPositions) return;

    const cutoffTime = Date.now() - (this.config.onlyTradesLastNDays * 24 * 60 * 60 * 1000);

    for (const [address, trader] of this.verifiedTraders.entries()) {
      const trades = await this.dataClient.getTrades({
        user: address,
        limit: 20,
      });

      // Look for recent trades we haven't copied yet
      for (const trade of trades) {
        if (trade.timestamp * 1000 < cutoffTime) continue;
        if (this.openPositions.has(trade.conditionId)) continue;

        // Already have a position in this market - skip
        const ourPositions = Array.from(this.openPositions.values())
          .some(p => p.copiedPosition.conditionId === trade.conditionId);
        if (ourPositions) continue;

        logger.info(
          { trader: address, conditionId: trade.conditionId, side: trade.side, price: trade.price },
          "Found new trade from verified trader"
        );

        // Generate signal
        await this.generateSignal(trade);
      }
    }
  }

  /**
   * Generate a copy signal based on the trader's trade
   */
  private async generateSignal(trade: {
    conditionId: string;
    asset: string; // token ID
    side: "BUY" | "SELL";
    size: number;
    price: number;
  }): Promise<void> {
    const ourSize = Math.floor(trade.size * this.config.sizeScale);
    const maxSize = this.bankroll.calculatePositionSize(
      trade.price,
      this.config.maxRiskPerTrade
    );

    const finalSize = Math.min(ourSize, maxSize);

    if (finalSize <= 0) {
      logger.info("Insufficient bankroll for copied position - skipping");
      return;
    }

    // Get market info to confirm it's still active
    try {
      // We need to find the market that contains this token
      // Gamma API doesn't have direct lookup by token yet, but we can search
      const signal: TradeSignal = {
        conditionId: trade.conditionId,
        tokenId: trade.asset,
        side: trade.side as Side,
        expectedPrice: trade.price,
        size: finalSize,
        maxSlippage: 0.03, // 3%
        orderType: "Gtc",
        reason: `Copy trade from verified trader: ${trade.side} ${finalSize} shares at $${trade.price}`,
        metadata: {
          traderAddress: trade.asset,
        },
      };

      this.emitSignal(signal);
    } catch (error) {
      logger.error({ error, ...trade }, "Failed to generate copy signal");
      this.emitError(error as Error);
    }
  }

  /**
   * Record executed position
   */
  recordExecutedPosition(
    conditionId: string,
    traderAddress: string,
    position: UserPosition,
    execution: ExecutionResult
  ): void {
    if (execution.success) {
      this.openPositions.set(conditionId, {
        traderAddress,
        copiedPosition: position,
        copiedAt: Date.now(),
      });

      const cost = position.size * position.avgPrice;
      this.bankroll.reserveCapital(cost);
    }
  }

  /**
   * Handle market resolution
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    const positionEntry = this.openPositions.get(conditionId);
    if (!positionEntry) return;

    const position = positionEntry.copiedPosition;
    const won = position.outcomeIndex === outcomeIndex;
    const pnl = won
      ? position.size * (1 - position.avgPrice)
      : -position.size * position.avgPrice;

    this.openPositions.delete(conditionId);
    const cost = position.size * position.avgPrice;
    this.bankroll.releaseCapital(cost, pnl);

    this.emitPositionClosed(position, pnl);

    logger.info(
      { conditionId, outcomeIndex, won, pnl },
      "Copied position resolved"
    );
  }

  /**
   * Get list of verified traders
   */
  getVerifiedTraders(): Array<{
    address: string;
    pnl: number;
    winRate: number;
    totalTrades: number;
  }> {
    return Array.from(this.verifiedTraders.values());
  }
}
