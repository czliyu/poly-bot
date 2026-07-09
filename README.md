# Polymarket Trading Bot

Modular, extensible trading bot for Polymarket with multiple strategy support.

## Features

- **Modular design** - Pluggable strategies, no core changes required to add new strategies
- **Multiple strategies out of the box**:
  - Domain-Expertise Trading - Trade what you know
  - Copy/Mirror Trading - Copy proven profitable traders
  - Cross-Platform Arbitrage - Lock guaranteed profit across venues
  - AI-Assisted Trading - Use AI as an analyst (not as a trader)
  - Near-Certain Yield - "Obvious NO" strategy for steady yield
  - DipArb - 15-minute crypto market dip arbitrage
- **Complete risk management** - Bankroll management, position limits, circuit breakers
- **Latest API support** - CLOB v2, Gamma, Data API, WebSocket real-time streaming

## Installation

```bash
npm install
cp .env.example .env
# Edit .env with your private key and configuration
```

## Environment Variables

```env
# Wallet
PRIVATE_KEY=your_private_key_here
POLYGON_RPC_URL=https://polygon-rpc.com

# API (auto-generated after first derivation)
POLYMARKET_API_KEY=
POLYMARKET_API_SECRET=
POLYMARKET_API_PASSPHRASE=

# CLOB endpoints
CLOB_HOST=https://clob.polymarket.com
GAMMA_HOST=https://gamma-api.polymarket.com
DATA_HOST=https://data-api.polymarket.com
WS_HOST=wss://ws-subscriptions-clob.polymarket.com/ws
```

## Usage

### Basic Example

```typescript
import { PolyBot } from './src';
import { DomainExpertiseStrategy } from './src/strategies/domain-expertise';

const bot = new PolyBot();
await bot.initialize();

// Add a strategy
const strategy = new DomainExpertiseStrategy({
  nicheTag: 'politics',
  maxRiskPerTrade: 0.02, // 2% of bankroll
  journalPath: './calibration-journal.json',
});

await bot.addStrategy(strategy);
await bot.start();
```

### Available Strategies

See [docs/strategies/](./docs/strategies/) for detailed documentation on each strategy.

## Architecture

See [docs/architecture/overview.md](./docs/architecture/overview.md) for architecture documentation.

## Project Structure

```
src/
├── clients/          # API clients
├── strategies/       # Strategy implementations (pluggable)
├── execution/        # Order execution engine
├── risk/             # Risk management
├── market/           # Market discovery and data processing
├── storage/          # Persistence and logging
├── types/            # Type definitions
└── utils/            # Utilities
```

## Testing

```bash
npm test
npm run build
```

## Dry-Run Mode

To test your strategy logic without actually sending orders to the exchange:

```bash
# Run in dry-run mode - all signals are simulated but no real orders are sent
DRY_RUN=true node dist/examples/domain-expertise.js
```

In dry-run mode:
- ✅ Full strategy logic runs (signal generation, risk checking)
- ✅ Internal position tracking and journaling updated
- ✅ Calibration recording works
- ❌ No orders are actually sent to the Polymarket API
- ❌ No blockchain transactions are submitted

Use dry-run mode for:
- Testing new strategy parameters
- Walk-forward testing/backtesting
- Debugging without risking real capital

## License

MIT