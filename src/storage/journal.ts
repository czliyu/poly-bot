/**
 * @file Trade Journal - logs all trades for analysis and calibration
 */

import * as fs from "fs";
import * as path from "path";
import type { JournalEntry, TradeSignal, ExecutionResult } from "../types/strategy";

export interface JournalConfig {
  filePath: string;
  flushAfterEach: boolean;
}

export class TradeJournal {
  private config: JournalConfig;
  private entries: JournalEntry[] = [];
  private dirty: boolean = false;

  constructor(config: JournalConfig) {
    this.config = config;
    this.load();
  }

  /**
   * Load existing journal from disk
   */
  private load(): void {
    if (fs.existsSync(this.config.filePath)) {
      try {
        const data = fs.readFileSync(this.config.filePath, "utf8");
        this.entries = JSON.parse(data);
        logger.info(`Loaded ${this.entries.length} journal entries`);
      } catch (error) {
        console.error("Failed to load trade journal:", error);
        this.entries = [];
      }
    }
  }

  /**
   * Save journal to disk
   */
  private save(): void {
    if (!this.dirty) return;

    try {
      // Ensure directory exists
      const dir = path.dirname(this.config.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const json = JSON.stringify(this.entries, null, 2);
      fs.writeFileSync(this.config.filePath, json, "utf8");
      this.dirty = false;
    } catch (error) {
      console.error("Failed to save trade journal:", error);
    }
  }

  /**
   * Log a new trade
   */
  logEntry(
    strategyId: string,
    strategyName: string,
    signal: TradeSignal,
    execution: ExecutionResult,
    probabilityEstimate?: number,
    marketPriceAtSignal?: number
  ): JournalEntry {
    const entry: JournalEntry = {
      strategyId,
      strategyName,
      signal,
      execution,
      probabilityEstimate,
      marketPriceAtSignal: marketPriceAtSignal || signal.expectedPrice,
      timestamp: Date.now(),
      resolved: false,
    };

    this.entries.push(entry);
    this.dirty = true;

    if (this.config.flushAfterEach) {
      this.save();
    }

    return entry;
  }

  /**
   * Mark a trade as resolved with outcome
   */
  markResolved(
    conditionId: string,
    tokenId: string,
    won: boolean,
    pnl: number
  ): boolean {
    const entry = this.entries.find(
      e =>
        !e.resolved &&
        e.signal.conditionId === conditionId &&
        e.signal.tokenId === tokenId
    );

    if (!entry) {
      return false;
    }

    entry.resolved = true;
    entry.outcome = won;
    entry.pnl = pnl;
    this.dirty = true;

    if (this.config.flushAfterEach) {
      this.save();
    }

    return true;
  }

  /**
   * Get all entries
   */
  getEntries(): JournalEntry[] {
    return [...this.entries];
  }

  /**
   * Get unresolved entries
   */
  getUnresolvedEntries(): JournalEntry[] {
    return this.entries.filter(e => !e.resolved);
  }

  /**
   * Calculate calibration accuracy for probability estimates
   * Returns how well our estimated probabilities match actual outcomes
   */
  calculateCalibration(): {
    total: number;
    accurate: number;
    accuracy: number;
    // Binned accuracy for calibration curve
    bins: Array<{
      bin: string;
      count: number;
      accuracy: number;
    }>;
  } {
    const resolved = this.entries.filter(e => e.resolved && e.probabilityEstimate !== undefined);

    if (resolved.length === 0) {
      return {
        total: 0,
        accurate: 0,
        accuracy: 0,
        bins: [],
      };
    }

    let accurate = 0;

    // Create 10% bins
    const bins: Array<{
      bin: string;
      count: number;
      accurate: number;
    }> = [];
    for (let i = 0; i < 10; i++) {
      bins.push({
        bin: `${i * 10}-${(i + 1) * 10}%`,
        count: 0,
        accurate: 0,
      });
    }

    resolved.forEach(entry => {
      const p = entry.probabilityEstimate!;
      const binIndex = Math.floor(p * 10);
      const clampedIndex = Math.max(0, Math.min(9, binIndex));

      bins[clampedIndex].count++;

      // Check if we were right:
      // If our p > 0.5 and outcome is true → accurate
      // If our p < 0.5 and outcome is false → accurate
      const ourPredictionYes = p >= 0.5;
      const actualYes = entry.outcome;

      if (ourPredictionYes === actualYes) {
        accurate++;
        bins[clampedIndex].accurate++;
      }
    });

    const accuracy = resolved.length > 0 ? accurate / resolved.length : 0;

    const binResult = bins.map(bin => ({
      bin: bin.bin,
      count: bin.count,
      accuracy: bin.count > 0 ? bin.accurate / bin.count : 0,
    }));

    return {
      total: resolved.length,
      accurate,
      accuracy,
      bins: binResult,
    };
  }

  /**
   * Calculate total PnL for a strategy
   */
  calculatePnL(strategyId?: string): {
    totalTrades: number;
    winningTrades: number;
    totalPnL: number;
    winRate: number;
  } {
    let entries = this.entries.filter(e => e.resolved);
    if (strategyId) {
      entries = entries.filter(e => e.strategyId === strategyId);
    }

    if (entries.length === 0) {
      return {
        totalTrades: 0,
        winningTrades: 0,
        totalPnL: 0,
        winRate: 0,
      };
    }

    let winningTrades = 0;
    let totalPnL = 0;

    entries.forEach(entry => {
      if (entry.pnl && entry.pnl > 0) {
        winningTrades++;
      }
      totalPnL += entry.pnl || 0;
    });

    return {
      totalTrades: entries.length,
      winningTrades,
      totalPnL,
      winRate: winningTrades / entries.length,
    };
  }

  /**
   * Flush to disk
   */
  flush(): void {
    this.save();
  }
}

// Import here to avoid circular dependency
import { logger } from "../utils/logger";
