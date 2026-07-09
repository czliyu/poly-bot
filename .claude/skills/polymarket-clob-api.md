---
name: polymarket-clob-api
description: Complete Polymarket CLOB API reference — all REST endpoints, error codes, parameters, and response schemas
version: 1.0.0
source: https://docs.polymarket.com/api-spec/clob-openapi.yaml
---

# Polymarket CLOB API

**Base URL:** `https://clob.polymarket.com` (Production) / `https://clob-staging.polymarket.com` (Staging)

---

## Authentication Headers

### L1 (Private Key) — Create/Derive API Keys

| Header | Description |
|--------|-------------|
| `POLY_ADDRESS` | Polygon signer address |
| `POLY_SIGNATURE` | EIP-712 signature (`ClobAuthDomain`, v1, chain 137) |
| `POLY_TIMESTAMP` | Current Unix timestamp |
| `POLY_NONCE` | Nonce (default 0) |

### L2 (HMAC-SHA256) — All Trading Operations

| Header | Description |
|--------|-------------|
| `POLY_ADDRESS` | Polygon signer address |
| `POLY_SIGNATURE` | HMAC-SHA256 signature (key = secret) |
| `POLY_TIMESTAMP` | Current Unix timestamp |
| `POLY_API_KEY` | API key UUID |
| `POLY_PASSPHRASE` | API passphrase |

---

## Account Endpoints

### API Keys

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/api-key` | L1 | Create API key (returns `{apiKey, secret, passphrase}`) |
| GET | `/auth/derive-api-key` | L1 | Derive existing API key |
| GET | `/auth/api-keys` | L1 | List all API keys |
| DELETE | `/auth/api-key` | L2 | Delete current API key |
| POST | `/auth/builder-api-key` | L2 | Create builder API key |
| GET | `/auth/builder-api-key` | L2 | List builder API keys |

### Balance & Allowance

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/balance-allowance` | L2 | Get balance & allowance |
| PUT | `/balance-allowance` | L2 | Force update |
| GET | `/balance-allowance/update` | L2 | Force update + return response |

**Parameters:** `asset_type` (`COLLATERAL`/`CONDITIONAL`), `token_id`, `signature_type` (0/1/2).

### Ban Status

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/auth/ban-status/closed-only` | L2 | Check closed-only status |

---

## Order Endpoints

### Create Orders

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/order` | L2 | Create single order |
| POST | `/orders` | L2 | Create multiple orders (max 15) |

**`POST /order` Request Body:**

| Field | Type | Description |
|-------|------|-------------|
| `order.maker` | string | Maker address |
| `order.signer` | string | Signer address |
| `order.tokenId` | string | Token/asset ID |
| `order.makerAmount` | string | Maker amount (wei) |
| `order.takerAmount` | string | Taker amount (wei) |
| `order.side` | string | `BUY` or `SELL` |
| `order.expiration` | string | Expiration timestamp |
| `order.timestamp` | string | Order timestamp (ms, for uniqueness) |
| `order.metadata` | string | `bytes32` metadata |
| `order.builder` | string | Builder code (`bytes32`) |
| `order.signature` | string | EIP-712 signature |
| `order.salt` | integer | Random salt |
| `order.signatureType` | integer | 0=EOA, 1=POLY_PROXY, 2=SAFE, 3=POLY_1271 |
| `owner` | string (UUID) | API key owner |
| `orderType` | string | `GTC`, `GTD`, `FOK`, `FAK` |
| `deferExec` | boolean | Defer execution |
| `postOnly` | boolean | Post-only flag |

**Response:**

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Accepted |
| `orderID` | string | Order hash |
| `status` | string | `live`, `matched`, `delayed`, `unmatched` |
| `makingAmount` | string | Amount maker receives |
| `takingAmount` | string | Amount taker receives |
| `errorMsg` | string | Empty on success |
| `transactionsHashes` | string[] | Present when matched |
| `tradeIDs` | string[] | Trade IDs when matched |

### Cancel Orders

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| DELETE | `/order` | L2 | Cancel single order |
| DELETE | `/orders` | L2 | Cancel multiple (max 1000) |
| DELETE | `/cancel-all` | L2 | Cancel all orders |
| DELETE | `/cancel-market-orders` | L2 | Cancel by market/token |

**Cancel Response:** `{ "canceled": ["0x..."], "not_canceled": {"0x...": "reason"} }`

### Query Orders

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/data/order/{orderID}` | L2 | Get single order |
| GET | `/data/orders` | L2 | Get user orders (paginated) |

**OpenOrder fields:** `id`, `status`, `owner`, `maker_address`, `market` (condition ID), `asset_id`, `side`, `original_size`, `size_matched`, `price`, `outcome`, `expiration`, `order_type`, `associate_trades`, `created_at`.

---

## Market Data Endpoints (No Auth)

### Orderbook

| Method | Path | Description |
|--------|------|-------------|
| GET | `/book` | Orderbook for single token (`?token_id=`) |
| GET | `/books` | Orderbooks via query (`?token_ids=a,b`) |
| POST | `/books` | Orderbooks via body (array of `{token_id}`) |

**OrderBookSummary Response:**

| Field | Type | Description |
|-------|------|-------------|
| `market` | string | Condition ID |
| `asset_id` | string | Token ID |
| `timestamp` | string | Snapshot timestamp |
| `hash` | string | Book state hash |
| `bids` | array | `[{price, size}]` sorted highest first |
| `asks` | array | `[{price, size}]` sorted lowest first |
| `min_order_size` | string | Minimum order size |
| `tick_size` | string | Min price increment |
| `neg_risk` | boolean | Neg risk flag |
| `last_trade_price` | string | Most recent trade price |

### Prices

| Method | Path | Description |
|--------|------|-------------|
| GET | `/price` | Best price (`?token_id=&side=BUY/SELL`) |
| GET | `/prices` | Prices via query (`?token_ids=a,b&sides=BUY,SELL`) |
| POST | `/prices` | Prices via body (array of `{token_id, side}`) |

### Midpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/midpoint` | Midpoint (`?token_id=`) → `{mid_price}` |
| GET | `/midpoints` | Midpoints via query (`?token_ids=a,b`) |
| POST | `/midpoints` | Midpoints via body |

### Spreads

| Method | Path | Description |
|--------|------|-------------|
| GET | `/spread` | Spread (`?token_id=`) → `{spread}` |
| POST | `/spreads` | Spreads via body |

### Last Trade Price

| Method | Path | Description |
|--------|------|-------------|
| GET | `/last-trade-price` | Single (`?token_id=`) |
| GET | `/last-trades-prices` | Via query (`?token_ids=a,b`, max 500) |
| POST | `/last-trades-prices` | Via body (max 500) |

### Market Info

| Method | Path | Description |
|--------|------|-------------|
| GET | `/simplified-markets` | Simplified market list |
| GET | `/sampling-markets` | Sampling/rewards eligible markets |
| GET | `/sampling-simplified-markets` | Simplified sampling markets |
| GET | `/clob-markets/{condition_id}` | Full CLOB market details |
| GET | `/markets-by-token/{token_id}` | Resolve market from token ID |
| POST | `/markets/live-activity` | Bulk live activity |
| GET | `/markets/live-activity/{condition_id}` | Single live activity |

### Fees & Tick Size

| Method | Path | Description |
|--------|------|-------------|
| GET | `/fee-rate` | Fee rate (`?token_id=`) → `{base_fee}` |
| GET | `/fee-rate/{token_id}` | Fee rate via path |
| GET | `/tick-size` | Tick size (`?token_id=`) → `{minimum_tick_size}` |
| GET | `/tick-size/{token_id}` | Tick size via path |
| GET | `/neg-risk` | Neg risk (`?token_id=`) → `{neg_risk}` |
| GET | `/neg-risk/{token_id}` | Neg risk via path |

### Price History

| Method | Path | Description |
|--------|------|-------------|
| GET | `/prices-history` | Historical prices (`?market=&interval=&fidelity=&startTs=&endTs=`) |
| POST | `/batch-prices-history` | Batch historical prices |

### Server Time

| Method | Path | Description |
|--------|------|-------------|
| GET | `/time` | Server Unix timestamp |

---

## Error Codes

### Status Code Summary

| Code | Meaning | Common Causes |
|------|---------|---------------|
| 400 | Bad Request | Invalid params, malformed body, business logic violations |
| 401 | Unauthorized | Missing/invalid API key, bad HMAC, expired timestamp |
| 404 | Not Found | Market, order, or token ID doesn't exist |
| 425 | Too Early | Matching engine restarting — retry with backoff |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected — retry with backoff |
| 503 | Service Unavailable | Exchange paused, cancel-only, or post-only mode |

### Order Errors

| Error | Meaning |
|-------|---------|
| `invalid post-only order: order crosses book` | Post-only would match immediately |
| `Price breaks minimum tick size rule` | Price doesn't conform to tick size |
| `Size lower than the minimum` | Below minimum order size |
| `Duplicated` | Order ID already submitted |
| `crosses the book` | Order matches existing orders |
| `not enough balance / allowance` | Insufficient pUSD or token allowance |
| `invalid expiration` | Timestamp past or malformed |
| `order canceled in the CTF exchange contract` | On-chain cancel detected |
| `order match delayed due to market conditions` | Temporary delay |
| `FOK fully filled or killed` | Couldn't fully fill |
| `no orders found to match with FAK order` | Zero matches |
| `the market is not yet ready to process new orders` | Market not open |

### Matching Engine Errors

| Error | Action |
|-------|--------|
| `there are no matching orders` | No liquidity |
| `FOK orders are filled or killed` | Couldn't fully satisfy |
| `the trade contains rounding issues` | Precision error |
| `price discrepancy greater than allowed` | Slippage exceeded |

### Global Errors

| Status | Error | Action |
|--------|-------|--------|
| 401 | `Unauthorized/Invalid api key` | Check auth headers |
| 401 | `Invalid L1 Request headers` | HMAC or signature malformed |
| 503 | `Trading is currently disabled.` | Exchange paused |
| 429 | `Too Many Requests` | Back off with exponential retry |

**Note:** The API internally remaps status codes — `"not found"` → 404, `"unauthorized"` → 401, `"context canceled"` → 400. Always parse the error message for reliable classification.