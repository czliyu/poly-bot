/**
 * @file Strategy type definitions and base interfaces
 */

import type { Side } from "@polymarket/clob-client-v2";
import type { CalibrationRecord } from "../market/calibrator";
import type { UserPosition } from "./api";

export type { UserPosition };
export type { CalibrationRecord };

/**
 * Strategy status
 */
export type StrategyStatus = "idle" | "starting" | "running" | "stopping" | "stopped" | "error";

/**
 * Signal type - what action the strategy wants to take
 */
export interface TradeSignal {
  /** Market condition ID */
  conditionId: string;
  /** Token ID to trade */
  tokenId: string;
  /** Buy or sell */
  side: Side;
  /** Expected price (best ask for buy, best bid for sell) */
  expectedPrice: number;
  /** Size in shares */
  size: number;
  /** Maximum acceptable slippage */
  maxSlippage: number;
  /** Order type */
  orderType: "Gtc" | "Fok" | "Fak";
  /** Strategy-specific metadata */
  metadata?: Record<string, unknown>;
  /** Reasoning/description for logging */
  reason: string;
}

/**
 * Execution result
 */
export interface ExecutionResult {
  success: boolean;
  orderId?: string;
  actualPrice?: number;
  executedSize?: number;
  fee?: number;
  error?: string;
  timestamp: number;
}

/**
 * Trade journal entry
 */
export interface JournalEntry {
  strategyId: string;
  strategyName: string;
  signal: TradeSignal;
  execution: ExecutionResult;
  probabilityEstimate?: number;
  marketPriceAtSignal: number;
  timestamp: number;
  resolved?: boolean;
  outcome?: boolean;
  pnl?: number;
}

/**
 * Strategy configuration base interface
 */
export interface BaseStrategyConfig {
  /** Unique strategy identifier */
  id: string;
  /** Human-readable strategy name */
  name: string;
  /** Whether to enable automatic execution */
  autoExecute: boolean;
  /** Maximum risk per trade (% of bankroll, 0-1) */
  maxRiskPerTrade: number;
  /** Enabled/disabled */
  enabled: boolean;
  /** Dry-run mode - no actual orders are sent to the exchange */
  dryRun?: boolean;
}

/**
 * Strategy event callbacks
 */
export interface StrategyEvents {
  onSignal: (signal: TradeSignal) => void;
  onExecution: (result: ExecutionResult) => void;
  onPositionClosed: (position: UserPosition, pnl: number) => void;
  onError: (error: Error) => void;
}

/**
 * Base interface that all strategies must implement
 */
export interface Strategy {
  /** Get strategy ID */
  getId(): string;

  /** Get strategy name */
  getName(): string;

  /** Get current status */
  getStatus(): StrategyStatus;

  /** Get strategy configuration */
  getConfig(): BaseStrategyConfig;

  /** Initialize strategy - called once after creation */
  initialize(): Promise<void>;

  /** Start strategy - begin processing market data */
  start(): Promise<void>;

  /** Stop strategy - stop processing and cancel open orders */
  stop(): Promise<void>;

  /** Get current open positions tracked by this strategy */
  getOpenPositions(): Promise<UserPosition[]>;

  /** Handle market resolved event */
  onMarketResolved?(conditionId: string, outcomeIndex: number): Promise<void>;
}

/**
 * Bankroll information
 */
export interface BankrollInfo {
  totalUsd: number;
  availableUsd: number;
  lockedUsd: number;
  dailyPnl: number;
  totalTrades: number;
  winningTrades: number;
}

