# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build Commands
- `npm run build` - Full TypeScript build
- `npm run dev` - TypeScript watch mode development
- `npm test` - Run tests

## Code Architecture
- **`src/clients/`**: Polymarket API clients (CLOB, Gamma, Data, WebSocket) - handles all API interactions with Polymarket
- **`src/strategies/`**: Pluggable trading strategies - 5 different strategies implemented:
  - ai-assisted: AI-assisted news analysis trading
  - copy-trading: copy trades from successful public traders  
  - cross-arb: cross-platform arbitrage between Polymarket and other prediction markets  
  - dip-arb: arbitrage on sudden price dips in short-duration crypto markets  
  - domain-expertise: trade what you know with calibration tracking  
  - near-certain-yield: buy "NO" at high prices for low-risk yield  
- **`src/execution/`**: Order execution manager with retries, tracking, and dry-run support
- **`src/risk/`**: Bankroll management, position limits, and circuit breakers
- **`src/types/`**: Type definitions for all API responses and strategy configuration
- **Main entry**: Run specific strategies via example files in `examples/`

## Key Conventions
- Follow existing TypeScript coding style
- When adding dry-run mode, update existing interfaces with optional `dryRun` flag
- All API client errors are handled via custom error classes in `src/utils/errors`
- Use winston logger from `src/utils/logger` for structured logging
