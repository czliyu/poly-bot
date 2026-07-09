/**
 * @file Base Strategy - abstract base class that all strategies inherit from
 * Defines the common interface that the execution engine expects
 */

import { logger } from "../utils/logger";
import type {
  Strategy,
  StrategyStatus,
  BaseStrategyConfig,
  TradeSignal,
  ExecutionResult,
  StrategyEvents,
  UserPosition,
} from "../types/strategy";
import type { Side } from "@polymarket/clob-client-v2";

export abstract class BaseStrategy implements Strategy {
  protected status: StrategyStatus = "idle";
  protected config: BaseStrategyConfig;
  protected events: Partial<StrategyEvents>;

  constructor(config: BaseStrategyConfig, events: Partial<StrategyEvents> = {}) {
    this.config = config;
    this.events = events;
  }

  getId(): string {
    return this.config.id;
  }

  getName(): string {
    return this.config.name;
  }

  getStatus(): StrategyStatus {
    return this.status;
  }

  getConfig(): BaseStrategyConfig {
    return this.config;
  }

  /**
   * Initialize strategy - called once at startup
   * Override this in subclass for custom initialization
   */
  async initialize(): Promise<void> {
    logger.info({ strategy: this.getName(), id: this.getId() }, "Strategy initialized");
    this.status = "idle";
  }

  /**
   * Start strategy - begin processing market data
   */
  async start(): Promise<void> {
    logger.info({ strategy: this.getName(), id: this.getId() }, "Strategy starting");
    this.status = "running";
  }

  /**
   * Stop strategy - stop processing and clean up
   */
  async stop(): Promise<void> {
    logger.info({ strategy: this.getName(), id: this.getId() }, "Strategy stopping");
    this.status = "stopping";
    // Override in subclass to cancel orders and clean up connections
    this.status = "stopped";
    logger.info({ strategy: this.getName(), id: this.getId() }, "Strategy stopped");
  }

  /**
   * Get open positions tracked by this strategy
   * Override in subclass
   */
  async getOpenPositions(): Promise<UserPosition[]> {
    return [];
  }

  /**
   * Called when a market is resolved
   * Override in subclass if you need to handle this
   */
  async onMarketResolved(conditionId: string, outcomeIndex: number): Promise<void> {
    logger.debug({ strategy: this.getName(), conditionId, outcomeIndex }, "Market resolved notified");
  }

  /**
   * Emit a trade signal to the execution engine
   */
  protected emitSignal(signal: TradeSignal): void {
    if (this.events.onSignal) {
      this.events.onSignal(signal);
    }
    logger.info(
      {
        strategy: this.getName(),
        conditionId: signal.conditionId,
        side: signal.side,
        price: signal.expectedPrice,
        size: signal.size,
      },
      "Trade signal emitted"
    );
  }

  /**
   * Emit execution result
   */
  protected emitExecution(result: ExecutionResult): void {
    if (this.events.onExecution) {
      this.events.onExecution(result);
    }
    if (result.success) {
      logger.info(
        { strategy: this.getName(), orderId: result.orderId, price: result.actualPrice },
        "Execution successful"
      );
    } else {
      logger.warn(
        { strategy: this.getName(), error: result.error },
        "Execution failed"
      );
    }
  }

  /**
   * Emit position closed
   */
  protected emitPositionClosed(position: UserPosition, pnl: number): void {
    if (this.events.onPositionClosed) {
      this.events.onPositionClosed(position, pnl);
    }
    logger.info(
      { strategy: this.getName(), conditionId: position.conditionId, pnl },
      "Position closed"
    );
  }

  /**
   * Emit error
   */
  protected emitError(error: Error): void {
    if (this.events.onError) {
      this.events.onError(error);
    }
    logger.error(
      { strategy: this.getName(), error: error.message },
      "Strategy error"
    );
    this.status = "error";
  }

  /**
   * Update status
   */
  protected setStatus(status: StrategyStatus): void {
    this.status = status;
  }
}
