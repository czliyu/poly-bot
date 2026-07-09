/**
 * Example: Near-Certain Yield Strategy
 *
 * Buy "NO" at 97-98¢ on extremely unlikely outcomes.
 * Collect ~2-3% per trade when the market resolves.
 *
 * WARNING: One loss wipes out ~50 winning trades.
 * Only trade with completely clear resolution criteria,
 * and diversify across many uncorrelated events.
 */

import "dotenv/config";
import {
  CLOBService,
  GammaClient,
  BankrollManager,
  NearCertainYieldStrategy,
} from "../src";

// Configuration
const PRIVATE_KEY = process.env.PRIVATE_KEY as `0x${string}`;
const RPC_URL = process.env.POLYGON_RPC_URL || "https://polygon-rpc.com";

// Initialize
const clob = new CLOBService({
  privateKey: PRIVATE_KEY,
  rpcUrl: RPC_URL,
});

const gamma = new GammaClient();

const bankroll = new BankrollManager({
  totalBankroll: 2000,
  maxRiskPerTrade: 0.02, // 2% max per trade - important for diversification
  maxExposurePerMarket: 0.02,
  dailyStopLossPercent: 0.1,
});

const strategy = new NearCertainYieldStrategy(
  {
    id: "near-certain-yield",
    name: "Near-Certain Yield",
    maxPrice: 0.98, // Buy NO <= 98¢
    targetPrice: 0.97, // Target 97¢ for ~3%
    maxDaysToResolution: 7, // Only trade resolving within a week
    maxPerTrade: 0.02,
    minPositionsForMax: 10, // Need 10 positions before full size
    requireClearResolution: true,
    autoExecute: true,
    enabled: true,
  },
  gamma,
  clob,
  bankroll,
  {
    onSignal: (signal) => {
      console.log(`💰 Near-certain signal: ${signal.reason}`);
    },
  }
);

async function main() {
  console.log("Starting Near-Certain Yield strategy...");

  if (!clob.isAuthenticated()) {
    const creds = await clob.createOrDeriveApiKey();
    console.log("\nSave these API credentials to your .env:");
    console.log(`POLYMARKET_API_KEY=${creds.apiKey}`);
    console.log(`POLYMARKET_API_SECRET=${creds.secret}`);
    console.log(`POLYMARKET_API_PASSPHRASE=${creds.passphrase}`);
  }

  await strategy.initialize();

  const candidates = strategy.getCandidateMarkets();
  console.log(`\nFound ${candidates.length} candidate markets`);

  await strategy.start();

  // Print stats daily
  setInterval(() => {
    const stats = strategy.getPortfolioStats();
    console.log("\n=== Near-Certain Yield Stats ===");
    console.log(`Open positions: ${stats.openPositions}`);
    console.log(`Capital deployed: $${stats.totalCapitalDeployed.toFixed(2)}`);
    console.log(`Expected annual yield: ~${stats.expectedAnnualYield.toFixed(1)}%`);
    console.log("================================\n");
  }, 24 * 60 * 60 * 1000);

  console.log("\nStrategy running...");
}

main().catch(error => {
  console.error("Fatal error:", error);
  process.exit(1);
});
