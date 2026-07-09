# Architecture Overview

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    User / Entry Point                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Strategy 1 ──┐                                           │
│  Strategy 2 ──┼──► Execution Engine  ──► CLOB API            │
│  Strategy N ──┘                                           │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│              Gamma API ←──── Market Discovery               │
│              Data API  ←──── Trader Leaderboards            │
│            WebSocket ←──── Real-time Price Updates        │
└─────────────────────────────────────────────────────────────┘
```

## Module Responsibilities

### Clients (`src/clients/`)

Thin wrappers around Polymarket APIs with:
- Automatic retries for rate limits
- Consistent error handling
- TypeScript type definitions
- Exponential backoff

| Client | Purpose |
|--------|---------|
| `clob-client` | Trading - authentication, order creation, cancellation, market data |
| `gamma-client` | Market discovery, metadata, search |
| `data-client` | User positions, trades, leaderboards |
| `ws-client` | Real-time WebSocket subscriptions (market, user, sports) |

### Strategies (`src/strategies/`)

All strategies inherit from `BaseStrategy` and follow a common interface. This makes them pluggable - the execution engine doesn't care which strategy it's running.

| Strategy | Description | Documentation |
|----------|-------------|---------------|
| `domain-expertise` | Trade only what you know, calibrate your predictions | [docs](../../docs/strategies/polymarket-strategies.md#1-domain-expertise-trading) |
| `copy-trading` | Copy consistently profitable traders | [docs](../../docs/strategies/polymarket-strategies.md#2-copymirror-trading) |
| `cross-arb` | Cross-platform arbitrage across venues | [docs](../../docs/strategies/polymarket-strategies.md#3-cross-platform-arbitrage) |
| `ai-assisted` | AI as analyst, not as trader | [docs](../../docs/strategies/polymarket-strategies.md#4-news--ai-assisted-trading) |
| `near-certain-yield` | "Obvious NO" steady yield | [docs](../../docs/strategies/polymarket-strategies.md#5-near-certain-yield-obvious-no) |
| `dip-arb` | 15-minute crypto dip arbitrage | [docs](../../docs/strategies/dip-arb-strategy.md) |

### Execution (`src/execution/`)

| Module | Purpose |
|--------|---------|
| `order-manager` | Order lifecycle tracking, retries, status management |
| `slippage` | Slippage calculation from orderbook, max slippage checks |
| `validator` | Pre-validate order parameters (tick size, min size) before sending to API |

### Risk (`src/risk/`)

| Module | Purpose |
|--------|---------|
| `bankroll` | Position sizing based on fixed percentage rule (1-5%) |
| `limits` | Daily trade limits, category exposure limits, cooldown |
| `circuit-breaker` | Stop trading after drawdown or consecutive losses |

### Market (`src/market/`)

| Module | Purpose |
|--------|---------|
| `finder` | Filter and search markets by criteria |
| `stream` | Aggregate real-time price updates from WebSocket |
| `calibrator` | Probability prediction calibration logging |

### Storage (`src/storage/`)

| Module | Purpose |
|--------|---------|
| `journal` | Trade journal for PnL tracking and analysis |
| `state` | Bot state persistence for recovery after restart |

## Design Principles

1. **Modularity** - Each strategy is independent. Add/remove strategies without changing core code.
2. **Separation of Concerns** - API clients don't know about strategy logic, strategies don't know about persistence.
3. **Type Safety** - Full TypeScript coverage for all API interactions.
4. **Fail Fast** - Validate before sending orders to the exchange.
5. **Risk First** - Risk management built into every layer.

## Strategy Interface

All strategies implement this:

```typescript
interface Strategy {
  getId(): string;
  getName(): string;
  getStatus(): StrategyStatus;
  getConfig(): BaseStrategyConfig;

  initialize(): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;

  getOpenPositions(): Promise<UserPosition[]>;
  onMarketResolved?(conditionId: string, outcomeIndex: number): Promise<void>;
}
```

## Getting Started

1. Copy `.env.example` to `.env`
2. Add your private key
3. Pick a strategy from `examples/`
4. Run with `ts-node examples/strategy-name.ts`

## Dependencies

- `@polymarket/clob-client-v2` - Official CLOB client
- `viem` - Ethereum signing
- `pino` - Structured logging
- `dotenv` - Environment configuration
