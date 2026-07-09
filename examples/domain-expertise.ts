/**
 * Example: Domain-Expertise Strategy
 *
 * Trade what you know - only trade in a narrow niche you understand deeply.
 * Write down your probability before checking market price,
 * only trade when there's a meaningful edge.
 */

import "dotenv/config";
import {
  CLOBService,
  GammaClient,
  WebSocketClient,
  BankrollManager,
  DomainExpertiseStrategy,
  TradeJournal,
  OrderManager,
} from "../src";

// Configuration
const PRIVATE_KEY = process.env.PRIVATE_KEY as `0x${string}`;
const RPC_URL = process.env.POLYGON_RPC_URL || "https://polygon-rpc.com";
const JOURNAL_PATH = "./calibration-journal.json";

// Initialize clients
const clob = new CLOBService({
  privateKey: PRIVATE_KEY,
  rpcUrl: RPC_URL,
});

const gamma = new GammaClient();
const ws = new WebSocketClient();

// Initialize risk management
const bankroll = new BankrollManager({
  totalBankroll: 1000, // Start with $1000
  maxRiskPerTrade: 0.02, // 2% max per trade
  maxExposurePerMarket: 0.1, // 10% max per market
  dailyStopLossPercent: 0.2, // 20% daily stop loss
});

// Initialize journal
const journal = new TradeJournal({
  filePath: JOURNAL_PATH,
  flushAfterEach: true,
});

// Create strategy
const strategy = new DomainExpertiseStrategy(
  {
    id: "domain-politics",
    name: "Domain Expertise - Politics",
    nicheTag: "politics",
    minEdge: 0.10, // 10% minimum edge
    autoExecute: false, // Manual mode - you review opportunities
    maxRiskPerTrade: 0.02,
    enabled: true,
    maxDaysToExpiry: 30,
    minLiquidity: 1000,
  },
  gamma,
  clob,
  ws,
  bankroll,
  {
    onSignal: (signal) => {
      console.log("=== TRADE SIGNAL ===");
      console.log(`Condition: ${signal.conditionId}`);
      console.log(`Token: ${signal.tokenId}`);
      console.log(`Side: ${signal.side}`);
      console.log(`Expected Price: $${signal.expectedPrice}`);
      console.log(`Size: ${signal.size} shares`);
      console.log(`Reason: ${signal.reason}`);
      console.log("==================");
      // In autoExecute mode, the engine executes this
    },
  }
);

// Main
async function main() {
  console.log("Starting Domain-Expertise strategy...");

  // Create API credentials if not already done
  if (!clob.isAuthenticated()) {
    console.log("Deriving API credentials...");
    const creds = await clob.createOrDeriveApiKey();
    console.log(`API credentials derived. Save these in your .env:`);
    console.log(`POLYMARKET_API_KEY=${creds.apiKey}`);
    console.log(`POLYMARKET_API_SECRET=${creds.secret}`);
    console.log(`POLYMARKET_API_PASSPHRASE=${creds.passphrase}`);
  }

  await strategy.initialize();
  await strategy.start();

  console.log("Strategy running. Press Ctrl+C to stop.");

  // Print calibration stats every hour
  setInterval(() => {
    const stats = strategy.getCalibrationStats();
    console.log("\n=== Calibration Stats ===");
    console.log(`Total predictions: ${stats.total}`);
    console.log(`Resolved: ${stats.resolved}`);
    console.log(`Accuracy: ${(stats.accuracy * 100).toFixed(1)}%`);
    console.log("============================\n");
  }, 60 * 60 * 1000);
}

main().catch(error => {
  console.error("Fatal error:", error);
  process.exit(1);
});
