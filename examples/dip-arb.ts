/**
 * Example: DipArb Strategy - 15-minute crypto dip arbitrage
 *
 * Arbitrage strategy that exploits sudden 3-second price dips
 * in 15-minute UP/DOWN crypto markets. Buys both legs when
 * total cost drops below 0.95 and locks in profit.
 */

import "dotenv/config";
import {
  CLOBService,
  GammaClient,
  WebSocketClient,
  BankrollManager,
  DipArbStrategy,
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
const ws = new WebSocketClient();

const bankroll = new BankrollManager({
  totalBankroll: 1000,
  maxRiskPerTrade: 0.05,
  maxExposurePerMarket: 0.1,
  dailyStopLossPercent: 0.1,
});

const strategy = new DipArbStrategy(
  {
    id: "diparb-crypto",
    name: "DipArb - 15min Crypto",
    coins: ["BTC", "ETH", "SOL", "XRP"],
    preferDuration: "15m",
    dipThreshold: 0.15, // 15% drop in 3s triggers signal
    sumTarget: 0.95, // UP + DOWN <= 0.95 to trigger
    minProfitRate: 0.03, // 3% minimum profit
    maxSlippage: 0.02,
    slidingWindowMs: 3000, // 3 second window
    windowMinutes: 2, // Only trade in first 2 minutes
    leg2TimeoutSeconds: 300,
    shares: 20, // 20 shares per trade
    autoExecute: true,
    enableSurge: true, // Also detect sudden surges for symmetric arb
    surgeThreshold: 0.15,
    enabled: true,
    maxRiskPerTrade: 0.05,
  },
  gamma,
  clob,
  ws,
  bankroll,
  {
    onSignal: (signal) => {
      console.log(`🚀 DipArb signal: ${signal.reason}`);
    },
    onExecution: (result) => {
      if (result.success) {
        console.log(`✅ Order executed: ${result.orderId}`);
      } else {
        console.log(`❌ Order failed: ${result.error}`);
      }
    },
  }
);

async function main() {
  console.log("Starting DipArb strategy...");

  // Connect WebSocket
  ws.connectMarket();

  if (!clob.isAuthenticated()) {
    const creds = await clob.createOrDeriveApiKey();
    console.log("\nSave these API credentials to your .env:");
    console.log(`POLYMARKET_API_KEY=${creds.apiKey}`);
    console.log(`POLYMARKET_API_SECRET=${creds.secret}`);
    console.log(`POLYMARKET_API_PASSPHRASE=${creds.passphrase}`);
  }

  await strategy.initialize();
  await strategy.start();

  const stats = strategy.getStats();
  console.log(`\nStarted with ${stats.activeRounds} active rounds`);

  // Print stats every 30 minutes
  setInterval(() => {
    const currentStats = strategy.getStats();
    console.log("\n=== DipArb Stats ===");
    console.log(`Completed rounds: ${currentStats.completedRounds}`);
    console.log(`Profitable rounds: ${currentStats.profitableRounds}`);
    console.log(`Total profit: $${currentStats.totalProfit.toFixed(2)}`);
    console.log("====================\n");
  }, 30 * 60 * 1000);

  console.log("\nDipArb running, waiting for dips...");
}

main().catch(error => {
  console.error("Fatal error:", error);
  process.exit(1);
});
