---
name: polymarket-data-api
description: Complete Polymarket Data API reference — positions, trades, activity, holders, OI, leaderboard, builder analytics
version: 1.0.0
source: https://docs.polymarket.com/api-spec/data-openapi.yaml
---

# Polymarket Data API

**Base URL:** `https://data-api.polymarket.com`

Fully public — no authentication required. User positions, trades, activity, holder data, open interest, leaderboards, and builder analytics.

---

## Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Health check — returns `{"data": "OK"}` |

---

## Positions

### Current Positions

**`GET /positions`**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `user` | Address (0x...) | ✅ | User address |
| `market` | Hash64[] | ❌ | Condition IDs (CSV, exclusive with `eventId`) |
| `eventId` | integer[] | ❌ | Event IDs (CSV, exclusive with `market`) |
| `sizeThreshold` | number | ❌ | Min size filter (default 1) |
| `redeemable` | boolean | ❌ | Filter redeemable only |
| `mergeable` | boolean | ❌ | Filter mergeable only |
| `limit` | integer | ❌ | Max 500 (default 100) |
| `offset` | integer | ❌ | Max 10000 |
| `sortBy` | enum | ❌ | `TOKENS`, `CURRENT`, `INITIAL`, `CASHPNL`, `PERCENTPNL`, `TITLE`, `RESOLVING`, `PRICE`, `AVGPRICE` |
| `sortDirection` | enum | ❌ | `ASC` / `DESC` |
| `title` | string | ❌ | Filter by market title |

**Response fields per position:** `proxyWallet`, `asset`, `conditionId`, `size`, `avgPrice`, `initialValue`, `currentValue`, `cashPnl`, `percentPnl`, `totalBought`, `realizedPnl`, `percentRealizedPnl`, `curPrice`, `redeemable`, `mergeable`, `title`, `slug`, `icon`, `eventSlug`, `outcome`, `outcomeIndex`, `oppositeOutcome`, `oppositeAsset`, `endDate`, `negativeRisk`.

### Closed Positions

**`GET /closed-positions`**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `user` | Address | ✅ | User address |
| `market` | Hash64[] | ❌ | Condition IDs (CSV) |
| `eventId` | integer[] | ❌ | Event IDs |
| `title` | string | ❌ | Filter by title |
| `limit` | integer | 10 | Max 50 |
| `offset` | integer | 0 | Max 100000 |
| `sortBy` | enum | `REALIZEDPNL` | `REALIZEDPNL`, `TITLE`, `PRICE`, `AVGPRICE`, `TIMESTAMP` |
| `sortDirection` | enum | `DESC` | `ASC` / `DESC` |

**Response fields:** `proxyWallet`, `asset`, `conditionId`, `avgPrice`, `totalBought`, `realizedPnl`, `curPrice`, `timestamp`, `title`, `slug`, `icon`, `eventSlug`, `outcome`, `outcomeIndex`, `oppositeOutcome`, `oppositeAsset`, `endDate`.

### Positions for a Market

**`GET /v1/market-positions`**

| Param | Type | Description |
|-------|------|-------------|
| `market` | Hash64 | ✅ Condition ID |
| `user` | Address | ❌ Filter by proxy wallet |
| `status` | enum | `OPEN` / `CLOSED` / `ALL` |
| `sortBy` | enum | `TOKENS`, `CASH_PNL`, `REALIZED_PNL`, `TOTAL_PNL` |
| `limit` | integer | Max 500 per outcome token |
| `offset` | integer | Max 10000 |

Returns per-outcome-token arrays of positions with: `proxyWallet`, `name`, `profileImage`, `verified`, `asset`, `conditionId`, `avgPrice`, `size`, `currPrice`, `currentValue`, `cashPnl`, `totalBought`, `realizedPnl`, `totalPnl`, `outcome`, `outcomeIndex`.

---

## Trades

**`GET /trades`**

| Param | Type | Description |
|-------|------|-------------|
| `user` | Address | ❌ Filter by user |
| `market` | Hash64[] | ❌ Condition IDs (CSV, exclusive with `eventId`) |
| `eventId` | integer[] | ❌ Event IDs (CSV) |
| `side` | enum | ❌ `BUY` / `SELL` |
| `limit` | integer | Max 10000 (default 100) |
| `offset` | integer | Max 10000 |
| `takerOnly` | boolean | Default true |
| `filterType` | enum | `CASH` / `TOKENS` (must pair with `filterAmount`) |
| `filterAmount` | number | Must pair with `filterType` |

**Response fields:** `proxyWallet`, `side`, `asset`, `conditionId`, `size`, `price`, `timestamp`, `title`, `slug`, `icon`, `eventSlug`, `outcome`, `outcomeIndex`, `name`, `pseudonym`, `bio`, `profileImage`, `transactionHash`.

---

## Activity

**`GET /activity`**

| Param | Type | Description |
|-------|------|-------------|
| `user` | Address | ✅ User address |
| `market` | Hash64[] | ❌ Condition IDs (CSV) |
| `eventId` | integer[] | ❌ Event IDs |
| `type` | enum[] | CSV: `TRADE`, `SPLIT`, `MERGE`, `REDEEM`, `REWARD`, `CONVERSION`, `DEPOSIT`, `WITHDRAWAL`, `YIELD`, `MAKER_REBATE`, `TAKER_REBATE`, `REFERRAL_REWARD` |
| `start` | integer | ❌ Lower-bound timestamp (epoch seconds) |
| `end` | integer | ❌ Upper-bound timestamp |
| `side` | enum | ❌ `BUY` / `SELL` |
| `limit` | integer | Max 500 |
| `offset` | integer | Max 10000 |
| `sortBy` | enum | `TIMESTAMP`, `TOKENS`, `CASH` |
| `sortDirection` | enum | `ASC` / `DESC` |

**Response fields:** `proxyWallet`, `timestamp`, `conditionId`, `type` (activity type), `size`, `usdcSize`, `transactionHash`, `price`, `asset`, `side`, `outcomeIndex`, `title`, `slug`, `icon`, `eventSlug`, `outcome`, `name`, `pseudonym`, `bio`, `profileImage`, `isCombo` (optional).

### Combo Activity

**`GET /v1/activity/combos`**

| Param | Type | Description |
|-------|------|-------------|
| `user` | Address | ✅ |
| `market_id` | ComboConditionId[] | ❌ Combo condition IDs |
| `limit` | integer | Max 500 (default 50) |
| `offset` | integer | Max 10000 |

Returns paginated combo lifecycle events (split, merge, redeem, convert, compress, wrap, unwrap) with per-leg breakdown.

---

## Combo Positions

**`GET /v1/positions/combos`**

| Param | Type | Default |
|-------|------|---------|
| `user` | Address | ✅ |
| `status` | enum | ❌ `OPEN`, `PARTIAL`, `RESOLVED_WIN`, `RESOLVED_LOSS` |
| `sort` | enum | `current_value_desc` |
| `market_id` | ComboConditionId[] | ❌ |
| `limit` | integer | 20 (max 100) |
| `offset` | integer | 0 (max 10000) |

Returns: `combo_condition_id`, `combo_position_id`, `shares_balance`, `entry_avg_price_usdc`, `entry_cost_usdc`, `realized_payout_usdc`, `total_cost_usdc`, `status`, `first_entry_at`, `resolved_at`, `legs_total`, `legs_resolved`, `legs_pending`, `legs[]` (with per-leg outcome, market, and event details).

---

## Holders

**`GET /holders`**

| Param | Type | Description |
|-------|------|-------------|
| `market` | Hash64[] | ✅ Condition IDs (CSV) |
| `limit` | integer | Max 20 per token |
| `minBalance` | integer | Min token balance (default 1) |

Returns per-token holder lists with: `proxyWallet`, `name`, `pseudonym`, `bio`, `profileImage`, `amount`, `outcomeIndex`.

---

## Value & Open Interest

| Method | Path | Description |
|--------|------|-------------|
| GET | `/value` | Total position value (`?user=0x...`) |
| GET | `/oi` | Open interest (`?market=cond1,cond2`) |
| GET | `/traded` | Total markets a user has traded (`?user=0x...`) |
| GET | `/live-volume` | Live volume for an event (`?id=123`) |

---

## Leaderboard

### Trader Leaderboard

**`GET /v1/leaderboard`**

| Param | Type | Default |
|-------|------|---------|
| `category` | enum | `OVERALL` — `POLITICS`, `SPORTS`, `ESPORTS`, `CRYPTO`, `CULTURE`, `MENTIONS`, `WEATHER`, `ECONOMICS`, `TECH`, `FINANCE` |
| `timePeriod` | enum | `DAY` — `DAY`, `WEEK`, `MONTH`, `ALL` |
| `orderBy` | enum | `PNL` — `PNL`, `VOL` |
| `limit` | integer | 25 (max 50) |
| `offset` | integer | 0 (max 1000) |
| `user` | Address | ❌ Filter single user |
| `userName` | string | ❌ Filter by username |

Returns: `rank`, `proxyWallet`, `userName`, `vol`, `pnl`, `profileImage`, `xUsername`, `verifiedBadge`.

### Builder Leaderboard

**`GET /v1/builders/leaderboard`**

| Param | Type | Default |
|-------|------|---------|
| `timePeriod` | enum | `DAY` — `DAY`, `WEEK`, `MONTH`, `ALL` |
| `limit` | integer | 25 (max 50) |
| `offset` | integer | 0 (max 1000) |

Returns: `rank`, `builder`, `builderCode`, `volume`, `activeUsers`, `verified`, `builderLogo`.

### Builder Volume Time-Series

**`GET /v1/builders/volume`**

| Param | Type | Default |
|-------|------|---------|
| `timePeriod` | enum | `DAY` — `DAY`, `WEEK`, `MONTH`, `ALL` |

Returns daily volume entries: `dt` (ISO 8601), `builder`, `builderCode`, `builderLogo`, `verified`, `volume`, `activeUsers`, `rank`.

---

## Accounting Snapshot

**`GET /v1/accounting/snapshot`**

| Param | Type | Required |
|-------|------|----------|
| `user` | Address | ✅ |

Returns a ZIP file containing `positions.csv` and `equity.csv`.

---

## Error Response

All endpoints return `{ "error": "message" }` on 400/401/500.