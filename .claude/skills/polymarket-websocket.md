---
name: polymarket-websocket
description: Complete Polymarket WebSocket reference — market, user, sports, and RTDS channels with message formats and event types
version: 1.0.0
source: https://docs.polymarket.com/market-data/websocket/overview
---

# Polymarket WebSocket API

Four channels: **Market**, **User**, **Sports**, **RTDS** (Real-Time Data Socket).

---

## Channel Overview

| Channel | Endpoint | Auth | Purpose |
|---------|----------|------|---------|
| Market | `wss://ws-subscriptions-clob.polymarket.com/ws/market` | No | Orderbook, prices, trades |
| User | `wss://ws-subscriptions-clob.polymarket.com/ws/user` | Yes | Personal order/trade updates |
| Sports | `wss://sports-api.polymarket.com/ws` | No | Live game scores and status |
| RTDS | `wss://ws-live-data.polymarket.com` | Optional | Crypto/equity prices, comments |

---

## Market Channel

### Subscribe

```json
{
  "assets_ids": ["token_id_1", "token_id_2"],
  "type": "market",
  "custom_feature_enabled": true
}
```

`custom_feature_enabled` enables `best_bid_ask`, `new_market`, and `market_resolved` events.

### Events

| Type | Description | Needs Custom Feature |
|------|------------|---------------------|
| `book` | Full orderbook snapshot | No |
| `price_change` | Price level updates | No |
| `tick_size_change` | Tick size changes | No |
| `last_trade_price` | Trade executions | No |
| `best_bid_ask` | Best prices update | Yes |
| `new_market` | New market created | Yes |
| `market_resolved` | Market resolution | Yes |

**Critical:** `tick_size_change` — if tick size changes and you continue using the old value, orders will be rejected.

### Dynamic Subscription

```json
// Subscribe more
{"assets_ids": ["new_id"], "operation": "subscribe", "custom_feature_enabled": true}
// Unsubscribe
{"assets_ids": ["old_id"], "operation": "unsubscribe"}
```

---

## User Channel

### Subscribe

```json
{
  "auth": {
    "apiKey": "your-api-key",
    "secret": "your-api-secret",
    "passphrase": "your-passphrase"
  },
  "markets": ["0x1234...condition_id"],
  "type": "user"
}
```

**Key:** User channel subscribes by **condition IDs** (market identifiers), not asset IDs. Each market has one condition ID but two token IDs.

### Events

| Type | Description |
|------|-------------|
| `trade` | Trade lifecycle updates (MATCHED → CONFIRMED) |
| `order` | Order placements, updates, cancellations |

### Dynamic Subscription

```json
{"markets": ["0x1234..."], "operation": "subscribe"}
```

---

## Sports Channel

### Connection

Simply connect — data begins flowing for all active events. No subscription message needed.

### Events

| Type | Description |
|------|-------------|
| `sport_result` | Live game scores, periods, status |

---

## RTDS (Real-Time Data Socket)

**Endpoint:** `wss://ws-live-data.polymarket.com`

### Generic Message Format

```json
{
  "topic": "topic_name",
  "type": "event_type",
  "timestamp": 1753314064237,
  "payload": { ... }
}
```

### Generic Subscription

```json
{
  "action": "subscribe",
  "subscriptions": [{
    "topic": "topic_name",
    "type": "message_type",
    "filters": "optional_filter_string",
    "gamma_auth": { "address": "wallet_address" }
  }]
}
```

Use `"action": "unsubscribe"` to stop.

### 1. Crypto Prices (Binance)

**Topic:** `crypto_prices` | **Type:** `update`

**Symbols:** `solusdt`, `btcusdt`, `ethusdt`, `xrpusdt` (lowercase concatenated)

**Subscribe to specific:**
```json
{
  "action": "subscribe",
  "subscriptions": [{
    "topic": "crypto_prices",
    "type": "update",
    "filters": "solusdt,btcusdt,ethusdt"
  }]
}
```

**Payload:** `{symbol, timestamp, value}`

### 2. Crypto Prices (Chainlink)

**Topic:** `crypto_prices_chainlink` | **Type:** `*` (recommended) or `update`

**Symbols:** `eth/usd`, `btc/usd`, `sol/usd`, `xrp/usd` (slash-separated)

**Subscribe specific:**
```json
{
  "action": "subscribe",
  "subscriptions": [{
    "topic": "crypto_prices_chainlink",
    "type": "*",
    "filters": "{\"symbol\":\"eth/usd\"}"
  }]
}
```

### 3. Equity Prices (Pyth)

**Topic:** `equity_prices` | **Type:** `update` or `*` (includes snapshots)

On subscribe, server sends a 2-minute historical snapshot.

**Supported symbols:**

| Type | Symbols |
|------|---------|
| Stocks | AAPL, TSLA, MSFT, GOOGL, AMZN, META, NVDA, NFLX, PLTR, OPEN, RKLB, ABNB, COIN, HOOD |
| ETFs | QQQ, SPY, EWY, VXX |
| Forex | EURUSD, GBPUSD, USDCAD, USDJPY, USDKRW |
| Metals | XAUUSD (Gold), XAGUSD (Silver) |
| Commodities | WTI (Crude), CC (Cocoa), NGD (Natural Gas) |

**Price-to-beat helper:** `GET https://polymarket.com/api/equity/price-to-beat/{slug}`

**Live update payload:** `{symbol, value, full_accuracy_value, timestamp, received_at, is_carried_forward}`
**Snapshot payload:** `{symbol, data: [{timestamp, value}, ...]}`

When market is closed, `is_carried_forward: true` with last known price.

### 4. Comments

**Topic:** `comments`

| Type | Description |
|------|-------------|
| `comment_created` | New comment or reply |
| `comment_removed` | Comment removed |
| `reaction_created` | Reaction added |
| `reaction_removed` | Reaction removed |

**Payload:** `{body, createdAt, id, parentCommentID, parentEntityID, parentEntityType, profile, reactionCount, replyAddress, reportCount, userAddress}`

---

## Heartbeat

| Channel | Mechanism |
|---------|-----------|
| Market | Client sends `PING` every 10s, server replies `PONG` |
| User | Client sends `PING` every 10s, server replies `PONG` |
| Sports | Server sends `ping` every 5s, client must respond `pong` within 10s |
| RTDS | Client sends `PING` every 5s |

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Connection closes immediately | Send valid subscription message immediately after connecting |
| Drops after ~10s | Missing heartbeats |
| No messages received | Verify asset/condition IDs, confirm markets active, set `custom_feature_enabled: true` for advanced events |
| Auth failed (user channel) | Check API credentials |