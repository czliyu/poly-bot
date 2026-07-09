/**
 * @file DipArb Strategy - 15-minute crypto UP/DOWN market dip arbitrage
 *
 * Uses the rule: UP + DOWN = $1 at settlement.
 * When a sudden panic dip drops the sum of UP + DOWN below 1, buy both to lock arbitrage profit.
 *
 * Based on: docs/strategies/dip-arb-strategy.md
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
  TradeSignal,
  ExecutionResult,
  UserPosition,
} from "../types/strategy";
import type { WsPriceUpdate, WsMessage } from "../types/api";

export interface DipArbConfig extends BaseStrategyConfig {
  /** Coins to monitor */
  coins: string[]; // ["BTC", "ETH", "SOL", "XRP"]
  /** Preferred duration */
  preferDuration: "5m" | "15m";
  /** Dip threshold - % drop in 3s */
  dipThreshold: number;
  /** Target sum of UP + DOWN to trigger arbitrage */
  sumTarget: number;
  /** Minimum profit rate */
  minProfitRate: number;
  /** Maximum slippage */
  maxSlippage: number;
  /** Sliding window for dip detection (ms) */
  slidingWindowMs: number;
  /** Only trade within this many minutes after round starts */
  windowMinutes: number;
  /** Timeout waiting for second leg (seconds) */
  leg2TimeoutSeconds: number;
  /** Shares per trade */
  shares: number;
  /** Enable automatic execution */
  autoExecute: boolean;
  /** Enable surge detection (symmetric for sudden rally) */
  enableSurge: boolean;
  /** Surge threshold */
  surgeThreshold: number;
}

const DEFAULT_CONFIG: Partial<DipArbConfig> = {
  dipThreshold: 0.15, // 15%
  sumTarget: 0.95, // total cost <= 0.95 for at least 5% profit
  minProfitRate: 0.03, // 3%
  maxSlippage: 0.02, // 2%
  slidingWindowMs: 3000, // 3 seconds
  windowMinutes: 2, // only first 2 minutes after round starts
  leg2TimeoutSeconds: 300, // 5 minutes
  shares: 20,
  autoExecute: true,
  enableSurge: true,
  surgeThreshold: 0.15,
  maxRiskPerTrade: 1, // already fixed by shares
};

interface RoundState {
  conditionId: string;
  upTokenId: string;
  downTokenId: string;
  coin: string;
  startTime: number;
  endTime: number;
  openPrice: {
    up: number;
    down: number;
  };
  priceHistory: Array<{
    time: number;
    up: number;
    down: number;
  }>;
  status: "waiting" | "leg1-filled" | "complete";
  leg1?: {
    side: "up" | "down";
    price: number;
    shares: number;
  };
}

export class DipArbStrategy extends BaseStrategy {
  protected config: DipArbConfig;
  private gamma: GammaClient;
  private clob: CLOBService;
  private ws: WebSocketClient;
  private bankroll: BankrollManager;
  private activeRounds: Map<string, RoundState> = new Map();
  private completedRounds: number = 0;
  private profitableRounds: number = 0;
  private totalProfit: number = 0;
  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private priceUpdateCallback: ((message: WsMessage<WsPriceUpdate>) => void) | null = null;

  constructor(
    config: DipArbConfig,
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
   * Initialize - find current active rounds
   */
  async initialize(): Promise<void> {
    await super.initialize();
    await this.findActiveRounds();
    logger.info(
      { found: this.activeRounds.size, coins: this.config.coins },
      "DipArb strategy initialized"
    );
    this.setStatus("idle");
  }

  /**
   * Start monitoring
   */
  async start(): Promise<void> {
    await super.start();

    // Subscribe to price updates via WebSocket for all active rounds
    for (const [_, round] of this.activeRounds.entries()) {
      this.ws.subscribeMarket([round.upTokenId, round.downTokenId]);
    }

    // Listen for price updates
    this.priceUpdateCallback = (message: WsMessage<WsPriceUpdate>) => {
      this.handlePriceUpdate(message.payload);
    };
    this.ws.on("last_trade_price", this.priceUpdateCallback);

    // Check for expired rounds periodically
    this.checkInterval = setInterval(() => {
      this.cleanupExpiredRounds();
    }, 60 * 1000);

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
    // Unsubscribe
    for (const [_, round] of this.activeRounds.entries()) {
      this.ws.unsubscribeMarket([round.upTokenId, round.downTokenId]);
    }
    await super.stop();
  }

  /**
   * Get open positions
   */
  async getOpenPositions(): Promise<UserPosition[]> {
    // All open positions are completed arbitrage cycles waiting settlement
    // We hold both legs so it's always balanced
    return [];
  }

  /**
   * Find active 15-minute rounds for our coins
   */
  private async findActiveRounds(): Promise<void> {
    // Search for 15-minute crypto markets by tag/slug
    // This depends on how Polymarket organizes them
    const { events } = await this.gamma.getEvents({
      active: true,
      closed: false,
      limit: 50,
    });

    for (const event of events) {
      // Check if it's a 15-minute market for one of our coins
      const title = event.title.toLowerCase();
      const isOurCoin = this.config.coins.some(c =>
        title.includes(c.toLowerCase())
      );
      if (!isOurCoin) continue;

      const is15Min = title.includes("15") || title.includes("fifteen");
      const is5Min = title.includes("5") && !is15Min;
      if (this.config.preferDuration === "15m" && is5Min) continue;
      if (this.config.preferDuration === "5m" && !is5Min) continue;

      for (const market of event.markets) {
        if (!market.enableOrderBook) continue;

        const tokens = GammaClient.parseClobTokenIds(market);
        if (tokens.length !== 2) continue; // binary UP/DOWN

        // Assuming first token is UP, second is DOWN
        // This is standard for these markets
        const round: RoundState = {
          conditionId: market.conditionId,
          upTokenId: tokens[0],
          downTokenId: tokens[1],
          coin: this.config.coins.find(c => title.includes(c)) || "unknown",
          startTime: Date.now(),
          endTime: market.endDateIso
            ? new Date(market.endDateIso).getTime()
            : Date.now() + 15 * 60 * 1000,
          openPrice: {
            up: 0.5,
            down: 0.5,
          },
          priceHistory: [],
          status: "waiting",
        };

        // Get current opening prices
        try {
          round.openPrice.up = await this.clob.getPrice(round.upTokenId, Side.BUY);
          round.openPrice.down = await this.clob.getPrice(round.downTokenId, Side.BUY);
        } catch (error) {
          continue;
        }

        this.activeRounds.set(market.conditionId, round);
        this.ws.subscribeMarket([round.upTokenId, round.downTokenId]);

        logger.info(
          { coin: round.coin, conditionId: market.conditionId },
          "Found new dip arb round"
        );
      }
    }
  }

  /**
   * Handle incoming price update from WebSocket
   */
  private handlePriceUpdate(update: WsPriceUpdate): void {
    const round = this.findRoundForToken(update.tokenId);
    if (!round) return;
    if (round.status !== "waiting") return;

    // Check if we're still within the trading window
    const elapsedMinutes = (Date.now() - round.startTime) / (60 * 1000);
    if (elapsedMinutes > this.config.windowMinutes) {
      // Too late, no longer trading this round
      this.ws.unsubscribeMarket([round.upTokenId, round.downTokenId]);
      this.activeRounds.delete(round.conditionId);
      return;
    }

    // Record current price
    const now = Date.now();
    const isUp = update.tokenId === round.upTokenId;
    const currentPrice = update.lastTradePrice || update.bestAsk || 0.5;

    if (isUp) {
      round.priceHistory.push({
        time: now,
        up: currentPrice,
        down: round.openPrice.down,
      });
    } else {
      round.priceHistory.push({
        time: now,
        up: round.openPrice.up,
        down: currentPrice,
      });
    }

    // Check for dip signal
    const signal = this.checkDipSignal(round);
    if (signal) {
      logger.info(
        {
          coin: round.coin,
          side: signal.side,
          dropPercent: signal.dropPercent,
          currentSum: signal.currentSum,
        },
        "DipArb signal detected"
      );
      this.executeLeg1(round, signal);
    }

    // Check if we can do leg 2 after leg 1
    if ((round.status as RoundState["status"]) === "leg1-filled") {
      const arbOpportunity = this.checkArbitrageComplete(round);
      if (arbOpportunity) {
        logger.info(
          {
            totalCost: arbOpportunity.totalCost,
            profit: arbOpportunity.profit,
            profitRate: arbOpportunity.profitRate,
          },
          "DipArb complete - profit locked"
        );
        this.completedArb(round, arbOpportunity.profit);
      }
    }
  }

  /**
   * Find the round that contains this token
   */
  private findRoundForToken(tokenId: string): RoundState | null {
    for (const [_, round] of this.activeRounds.entries()) {
      if (round.upTokenId === tokenId || round.downTokenId === tokenId) {
        return round;
      }
    }
    return null;
  }

  /**
   * Check if we have a dip signal in the current window
   */
  private checkDipSignal(round: RoundState): {
    side: "up" | "down";
    dropPercent: number;
    currentSum: number;
  } | null {
    const now = Date.now();
    const windowStart = now - this.config.slidingWindowMs;

    // Get prices from window start
    let oldestPrice = null;
    for (const entry of round.priceHistory) {
      if (entry.time >= windowStart) {
        oldestPrice = entry;
        break;
      }
    }

    if (!oldestPrice) return null;

    const latest = round.priceHistory[round.priceHistory.length - 1];

    // Check UP dip
    const upDrop = (oldestPrice.up - latest.up) / oldestPrice.up;
    if (upDrop >= this.config.dipThreshold) {
      const currentSum = latest.up + latest.down;
      return { side: "up", dropPercent: upDrop, currentSum };
    }

    // Check DOWN dip (this is what we get after a rally)
    const downDrop = (oldestPrice.down - latest.down) / oldestPrice.down;
    if (downDrop >= this.config.dipThreshold && this.config.enableSurge) {
      const currentSum = latest.up + latest.down;
      return { side: "down", dropPercent: downDrop, currentSum };
    }

    return null;
  }

  /**
   * Execute the first leg after signal
   */
  private executeLeg1(round: RoundState, signal: {
    side: "up" | "down";
    currentSum: number;
    dropPercent: number;
  }): void {
    const tokenId = signal.side === "up" ? round.upTokenId : round.downTokenId;
    const latest = round.priceHistory[round.priceHistory.length - 1];
    const currentPrice = signal.side === "up" ? latest.up : latest.down;

    const totalShares = this.config.shares;
    const cost = signal.side === "up"
      ? currentPrice * totalShares
      : (1 - currentPrice) * totalShares;

    if (!this.bankroll.canTakeTrade(cost)) {
      logger.info("Insufficient bankroll for DipArb leg 1 - skipping");
      return;
    }

    const signalObj: TradeSignal = {
      conditionId: round.conditionId,
      tokenId,
      side: Side.BUY,
      expectedPrice: currentPrice,
      size: totalShares,
      maxSlippage: this.config.maxSlippage,
      orderType: "Fak",
      reason: `DipArb: ${(signal.dropPercent * 100).toFixed(1)}% drop detected in ${round.coin} (${this.config.slidingWindowMs / 1000}s window)`,
      metadata: {
        dipArb: true,
        leg: 1,
        round,
      },
    };

    round.status = "leg1-filled";
    round.leg1 = {
      side: signal.side,
      price: currentPrice,
      shares: totalShares,
    };

    this.bankroll.reserveCapital(cost);
    this.emitSignal(signalObj);
  }

  /**
   * Check if we can complete the arbitrage with leg 2
   */
  private checkArbitrageComplete(round: RoundState): {
    totalCost: number;
    profit: number;
    profitRate: number;
  } | null {
    const latest = round.priceHistory[round.priceHistory.length - 1];
    const totalCost = latest.up + latest.down;

    if (totalCost <= this.config.sumTarget) {
      const profit = 1 - totalCost;
      const profitRate = profit / totalCost;

      if (profitRate >= this.config.minProfitRate) {
        // Calculate cost for second leg and execute
        const leg1 = round.leg1!;
        const leg2Side = leg1.side === "up" ? "down" : "up";
        const leg2Price = leg2Side === "up" ? latest.up : latest.down;
        const leg2Shares = this.config.shares;
        const leg2Cost = leg2Side === "up"
          ? leg2Price * leg2Shares
          : (1 - leg2Price) * leg2Shares;

        if (!this.bankroll.canTakeTrade(leg2Cost)) {
          logger.info("Insufficient bankroll for DipArb leg 2 - skipping");
          return null;
        }

        // Emit signal for second leg
        const tokenId = leg2Side === "up" ? round.upTokenId : round.downTokenId;
        const signalObj: TradeSignal = {
          conditionId: round.conditionId,
          tokenId,
          side: Side.BUY,
          expectedPrice: leg2Price,
          size: leg2Shares,
          maxSlippage: this.config.maxSlippage,
          orderType: "Fak",
          reason: `DipArb leg 2: total cost ${totalCost.toFixed(3)}, profit ${profit.toFixed(3)}`,
          metadata: {
            dipArb: true,
            leg: 2,
            totalCost,
            profit,
          },
        };

        this.bankroll.reserveCapital(leg2Cost);
        this.emitSignal(signalObj);

        return { totalCost, profit, profitRate };
      }
    }

    return null;
  }

  /**
   * Record completed arbitrage
   */
  private completedArb(round: RoundState, profit: number): void {
    round.status = "complete";
    this.completedRounds++;
    if (profit > 0) {
      this.profitableRounds++;
    }
    this.totalProfit += profit;

    // The total cost is already reserved for both legs,
    // at settlement we get $1 back on each leg = $2 total
    // Profit is already locked
    // We don't need to track it further - just release when resolved

    logger.info(
      { round: round.conditionId, profit, totalProfit: this.totalProfit },
      "DipArb arbitrage completed"
    );
  }

  /**
   * Cleanup expired rounds
   */
  private cleanupExpiredRounds(): void {
    const now = Date.now();
    for (const [id, round] of this.activeRounds.entries()) {
      if (now > round.endTime) {
        this.ws.unsubscribeMarket([round.upTokenId, round.downTokenId]);
        this.activeRounds.delete(id);
      }
    }

    // Check if we need to find new rounds
    if (this.activeRounds.size === 0) {
      this.findActiveRounds().catch(error => {
        logger.error({ error }, "Error finding new rounds");
      });
    }
  }

  /**
   * Handle market resolution
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    const round = this.activeRounds.get(conditionId);
    if (!round || round.status !== "complete") return;

    // After resolution, both legs redeem for total $2
    // Our profit is already fixed - we just release capital
    const totalCost = this.config.shares * this.config.sumTarget; // approx
    this.bankroll.releaseCapital(totalCost, this.totalProfit);

    this.ws.unsubscribeMarket([round.upTokenId, round.downTokenId]);
    this.activeRounds.delete(conditionId);

    logger.info(
      { conditionId, outcomeIndex },
      "DipArb round resolved"
    );
  }

  /**
   * Get statistics
   */
  getStats(): {
    activeRounds: number;
    completedRounds: number;
    profitableRounds: number;
    totalProfit: number;
  } {
    return {
      activeRounds: this.activeRounds.size,
      completedRounds: this.completedRounds,
      profitableRounds: this.profitableRounds,
      totalProfit: this.totalProfit,
    };
  }
}
