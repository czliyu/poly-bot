/**
 * @file Probability Calibrator - keeps a journal of your predictions
 * Helps you understand if your probability estimates are well-calibrated
 */

import * as fs from "fs";
import * as path from "path";
import { logger } from "../utils/logger";

export interface CalibrationRecord {
  timestamp: number;
  estimatedProbability: number;
  marketProbabilityAtTime: number;
  resolved: boolean;
  outcome: boolean; // true = outcome matching our prediction happened
}

export interface CalibrationStats {
  total: number;
  resolved: number;
  unresolved: number;
  accuracy: number;
  // For calibration curve
  bins: Array<{
    bin: string;
    count: number;
    actualAccuracy: number;
    expectedAccuracy: number;
  }>;
  // Brier score - lower is better
  brierScore: number;
}

export class Calibrator {
  private filePath: string | null;
  private records: CalibrationRecord[] = [];
  private flushAfterEach: boolean;

  constructor(filePath: string | null, flushAfterEach: boolean = true) {
    this.filePath = filePath;
    this.flushAfterEach = flushAfterEach;
    this.load();
  }

  /**
   * Load existing records from disk
   */
  private load(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) {
      return;
    }

    try {
      const data = fs.readFileSync(this.filePath, "utf8");
      this.records = JSON.parse(data);
      logger.info(`Loaded ${this.records.length} calibration records`);
    } catch (error) {
      logger.error({ error }, "Failed to load calibration records");
      this.records = [];
    }
  }

  /**
   * Save records to disk
   */
  private save(): void {
    if (!this.filePath) return;

    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.records, null, 2), "utf8");
    } catch (error) {
      logger.error({ error }, "Failed to save calibration records");
    }
  }

  /**
   * Record a new prediction
   */
  record(estimatedProbability: number, marketProbability: number): CalibrationRecord {
    const record: CalibrationRecord = {
      timestamp: Date.now(),
      estimatedProbability,
      marketProbabilityAtTime: marketProbability,
      resolved: false,
      outcome: false,
    };

    this.records.push(record);

    if (this.flushAfterEach) {
      this.save();
    }

    return record;
  }

  /**
   * Mark a prediction as resolved
   */
  markResolved(index: number, outcome: boolean): boolean {
    if (index < 0 || index >= this.records.length) {
      return false;
    }

    this.records[index].resolved = true;
    this.records[index].outcome = outcome;

    if (this.flushAfterEach) {
      this.save();
    }

    return true;
  }

  /**
   * Find the most recent unresolved record matching a probability estimate
   */
  findUnresolved(estimatedProbability: number, tolerance: number = 0.05): number {
    for (let i = this.records.length - 1; i >= 0; i--) {
      const r = this.records[i];
      if (!r.resolved && Math.abs(r.estimatedProbability - estimatedProbability) < tolerance) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Calculate calibration statistics
   */
  calculateStats(): CalibrationStats {
    const resolved = this.records.filter(r => r.resolved);
    const unresolved = this.records.filter(r => !r.resolved);

    // Calculate overall accuracy (binary prediction - p >= 0.5 means yes)
    let correct = 0;
    let brierScore = 0;

    for (const record of resolved) {
      const prediction = record.estimatedProbability >= 0.5;
      if (prediction === record.outcome) {
        correct++;
      }

      // Brier score: (p - outcome)^2
      const outcome = record.outcome ? 1 : 0;
      brierScore += Math.pow(record.estimatedProbability - outcome, 2);
    }

    const accuracy = resolved.length > 0 ? correct / resolved.length : 0;
    const averageBrier = resolved.length > 0 ? brierScore / resolved.length : 0;

    // Calculate binned accuracy for calibration curve
    const bins: CalibrationStats["bins"] = [];
    for (let i = 0; i < 10; i++) {
      const lower = i * 0.1;
      const upper = (i + 1) * 0.1;
      const binRecords = resolved.filter(
        r => r.estimatedProbability >= lower && r.estimatedProbability < upper
      );

      if (binRecords.length === 0) {
        bins.push({
          bin: `${(lower * 100).toFixed(0)}-${(upper * 100).toFixed(0)}%`,
          count: 0,
          actualAccuracy: 0,
          expectedAccuracy: (lower + upper) / 2 * 100,
        });
        continue;
      }

      const binCorrect = binRecords.filter(r => r.outcome).length;
      const binAccuracy = binCorrect / binRecords.length;

      bins.push({
        bin: `${(lower * 100).toFixed(0)}-${(upper * 100).toFixed(0)}%`,
        count: binRecords.length,
        actualAccuracy: binAccuracy * 100,
        expectedAccuracy: ((lower + upper) / 2) * 100,
      });
    }

    return {
      total: this.records.length,
      resolved: resolved.length,
      unresolved: unresolved.length,
      accuracy,
      bins,
      brierScore: averageBrier,
    };
  }

  /**
   * Get all records
   */
  getRecords(): CalibrationRecord[] {
    return [...this.records];
  }

  /**
   * Get calibration quality assessment
   * Good calibration = actual accuracy close to expected probability
   */
  getQualityAssessment(): {
    score: number;
    assessment: string;
  } {
    const stats = this.calculateStats();
    let totalDeviation = 0;

    for (const bin of stats.bins) {
      if (bin.count > 0) {
        const deviation = Math.abs(bin.actualAccuracy - bin.expectedAccuracy);
        totalDeviation += deviation * (bin.count / stats.resolved);
      }
    }

    // Lower deviation = better calibration
    const normalizedScore = Math.max(0, 100 - totalDeviation);

    let assessment: string;
    if (normalizedScore >= 80) {
      assessment = "Excellent calibration - your predictions are well-calibrated";
    } else if (normalizedScore >= 60) {
      assessment = "Good calibration with room for improvement";
    } else if (normalizedScore >= 40) {
      assessment = "Poor calibration - you're likely overconfident";
    } else {
      assessment = "Very poor calibration - check your prediction process";
    }

    return {
      score: normalizedScore,
      assessment,
    };
  }

  /**
   * Flush to disk
   */
  flush(): void {
    this.save();
  }

  /**
   * Log stats to console
   */
  logStats(): void {
    const stats = this.calculateStats();
    const quality = this.getQualityAssessment();

    logger.info(
      {
        total: stats.total,
        resolved: stats.resolved,
        accuracy: (stats.accuracy * 100).toFixed(1) + "%",
        brierScore: stats.brierScore.toFixed(3),
        qualityScore: quality.score.toFixed(1),
      },
      "Calibration stats"
    );

    logger.info(quality.assessment);

    for (const bin of stats.bins) {
      if (bin.count > 0) {
        logger.debug(
          {
            bin: bin.bin,
            count: bin.count,
            actual: bin.actualAccuracy.toFixed(1) + "%",
            expected: bin.expectedAccuracy.toFixed(1) + "%",
          },
          "Calibration bin"
        );
      }
    }
  }
}
