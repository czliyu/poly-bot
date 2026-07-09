/**
 * @file State Persistence - saves bot state to disk for recovery after restart
 */

import * as fs from "fs";
import * as path from "path";
import { logger } from "../utils/logger";
import type { TrackedOrder } from "../execution/order-manager";

export interface SavedBotState {
  timestamp: number;
  openPositions: Array<{
    conditionId: string;
    tokenId: string;
    size: number;
    avgPrice: number;
    strategyId: string;
    side: string;
    entryTime: number;
  }>;
  openOrders: TrackedOrder[];
  bankroll: {
    totalBankroll: number;
    availableBankroll: number;
    lockedBankroll: number;
    dailyPnl: number;
  };
}

export interface StatePersistenceConfig {
  filePath: string;
  autoSave: boolean;
}

export class StatePersistence {
  private config: StatePersistenceConfig;

  constructor(config: StatePersistenceConfig) {
    this.config = config;
  }

  /**
   * Save current state to disk
   */
  save(state: SavedBotState): void {
    try {
      const dir = path.dirname(this.config.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const json = JSON.stringify(state, null, 2);
      fs.writeFileSync(this.config.filePath, json, "utf8");
      logger.debug("Bot state saved");
    } catch (error) {
      logger.error({ error }, "Failed to save bot state");
    }
  }

  /**
   * Load state from disk if it exists
   */
  load(): SavedBotState | null {
    if (!fs.existsSync(this.config.filePath)) {
      return null;
    }

    try {
      const data = fs.readFileSync(this.config.filePath, "utf8");
      const state = JSON.parse(data) as SavedBotState;
      logger.info(
        {
          openPositions: state.openPositions.length,
          openOrders: state.openOrders.length,
          timestamp: state.timestamp,
        },
        "Loaded saved bot state"
      );
      return state;
    } catch (error) {
      logger.error({ error }, "Failed to load bot state");
      return null;
    }
  }

  /**
   * Check if saved state exists
   */
  exists(): boolean {
    return fs.existsSync(this.config.filePath);
  }

  /**
   * Clear saved state (after full recovery)
   */
  clear(): void {
    if (fs.existsSync(this.config.filePath)) {
      fs.unlinkSync(this.config.filePath);
      logger.info("Saved bot state cleared");
    }
  }
}
