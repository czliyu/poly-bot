/**
 * Example: Copy Trading Strategy
 *
 * Systematically copy consistently profitable traders from the Polymarket leaderboard.
 * All trades are public, so we can track what the best traders are doing.
 */

import "dotenv/config";
import {
  CLOBService,
  GammaClient,
  DataClient,
  BankrollManager,
  CopyTradingStrategy,
} from "../src";

// Configuration
const PRIVATE_KEY = process.env.PRIVATE_KEY as `0x${string}`;
const RPC_URL = process.env.POLYGON_RPC_URL || "https://polygon-rpc.com";

// List of trader addresses to copy
// Get these from the Polymarket leaderboard: https://polymarket.com/leaderboard
const TRADERS_TO_COPY = [
  "0x...", // Add trader addresses here
];

// Initialize
const clob = new CLOBService({
  privateKey: PRIVATE_KEY,
  rpcUrl: RPC_URL,
});

const gamma = new GammaClient();
const dataClient = new DataClient();

const bankroll = new BankrollManager({
  totalBankroll: 500,
  maxRiskPerTrade: 0.01, // 1% per trade since we're copying multiple traders
  maxExposurePerMarket: 0.05,
  dailyStopLossPercent: 0.15,
});

const strategy = new CopyTradingStrategy(
  {
    id: "copy-trading",
    name: "Copy Trading - Top Traders",
    traderAddresses: TRADERS_TO_COPY,
    sizeScale: 0.05, // Copy 5% of the trader's position size
    minTotalPnl: 100, // Only copy traders with at least $100 profit
    minTrades: 10, // Minimum 10 trades to be considered
    minWinRate: 0.55, // Minimum 55% win rate
    onlyTradesLastNDays: 30, // Only copy trades from last 30 days
    maxOpenPositions: 5,
    autoExit: true, // Auto exit when trader exits
    autoExecute: true, // Auto-execute copied trades
    enabled: true,
    maxRiskPerTrade: 0.01,
  },
  dataClient,
  gamma,
  clob,
  bankroll,
  {
    onSignal: (signal) => {
      console.log(`📊 Copy trade signal: ${signal.reason}`);
    },
  }
);

async function main() {
  console.log("Starting Copy Trading strategy...");

  if (!clob.isAuthenticated()) {
    const creds = await clob.createOrDeriveApiKey();
    console.log("Save these API credentials to your .env:");
    console.log(`POLYMARKET_API_KEY=${creds.apiKey}`);
    console.log(`POLYMARKET_API_SECRET=${creds.secret}`);
    console.log(`POLYMARKET_API_PASSPHRASE=${creds.passphrase}`);
  }

  await strategy.initialize();

  const verified = strategy.getVerifiedTraders();
  console.log(`\nVerified traders (${verified.length}):`);
  verified.forEach(t => {
    console.log(`  ${t.address}: PnL $${t.pnl.toFixed(2)}, win rate ${(t.winRate * 100).toFixed(1)}%`);
  });

  await strategy.start();
  console.log("\nStrategy running...");
}

main().catch(error => {
  console.error("Fatal error:", error);
  process.exit(1);
});
