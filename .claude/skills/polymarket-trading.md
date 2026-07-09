---
name: polymarket-trading
description: Complete Polymarket CLOB trading reference — authentication, orders, orderbook, fees, bridge, gasless, CTF tokens, and builder attribution
version: 1.0.0
source: https://docs.polymarket.com/trading/
---

# Polymarket Trading Reference

Central Limit Order Book (CLOB) — hybrid-decentralized trading system. Order matching offchain, settlement onchain via Exchange contract on Polygon. Non-custodial. Orders are EIP-712 signed messages.

---

## 1. SDK Installation

| Language | Package | Install |
|----------|---------|---------|
| TypeScript | `@polymarket/clob-client-v2` + `viem` | `npm install @polymarket/clob-client-v2 viem` |
| Python | `py-clob-client-v2` | `pip install py-clob-client-v2` |
| Rust | `polymarket_client_sdk_v2` | `cargo add polymarket_client_sdk_v2 --features clob` |

**Relayer (gasless):** `@polymarket/builder-relayer-client` / `py-builder-relayer-client`

---

## 2. Authentication

### L1 (Private Key) — Create/Derive API Credentials

| Header | Description |
|--------|-------------|
| `POLY_ADDRESS` | Wallet address |
| `POLY_SIGNATURE` | EIP-712 signature (domain: `ClobAuthDomain`, v1, chain 137) |
| `POLY_TIMESTAMP` | Unix timestamp |
| `POLY_NONCE` | Request nonce |

### L2 (HMAC-SHA256) — All Trading Operations

| Header | Description |
|--------|-------------|
| `POLY_ADDRESS` | Wallet address |
| `POLY_SIGNATURE` | HMAC-SHA256 signature |
| `POLY_TIMESTAMP` | Unix timestamp |
| `POLY_API_KEY` | API key |
| `POLY_PASSPHRASE` | API passphrase |

**Flow:** Private key → L1 to derive L2 credentials → use L2 for all trading.

### Derive Credentials (TypeScript)
```typescript
import { ClobClient } from "@polymarket/clob-client-v2";
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const HOST = "https://clob.polymarket.com";
const CHAIN_ID = 137;
const account = privateKeyToAccount(process.env.PRIVATE_KEY as `0x${string}`);
const signer = createWalletClient({ account, transport: http() });

const tempClient = new ClobClient({ host: HOST, chain: CHAIN_ID, signer });
const apiCreds = await tempClient.createOrDeriveApiKey();
```

---

## 3. Signature Types

| ID | Wallet Type | Funder | Use Case |
|----|-------------|--------|----------|
| 0 | EOA | Your EOA wallet | Standalone, pays own gas |
| 1 | POLY_PROXY | Proxy wallet | Existing proxy wallet users |
| 2 | GNOSIS_SAFE | Safe wallet | Existing Safe users |
| 3 | POLY_1271 | Deposit wallet | **New API users (recommended)** |

---

## 4. Public Methods (No Auth)

| Method | Description |
|--------|-------------|
| `getMarkets()` | All markets |
| `getMarket(conditionId)` | Single market detail |
| `getSimplifiedMarkets()` | Lightweight market list |
| `getSamplingMarkets()` | Markets eligible for liquidity rewards |
| `getClobMarketInfo(conditionID)` | CLOB params (tokens, tick size, fees, RFQ) |
| `getOrderBook(tokenID)` | Full orderbook (bids/asks) |
| `getPrice(tokenID, side)` | Best price |
| `getMidpoint(tokenID)` | Midpoint = (best bid + best ask) / 2 |
| `getSpread(tokenID)` | Spread = best ask - best bid |
| `getPricesHistory(params)` | Historical prices (intervals: `1h`, `6h`, `1d`, `1w`, `max`) |
| `calculateMarketPrice(tokenID, side, amount, orderType)` | Estimated fill price with slippage |
| `getLastTradePrice(tokenID)` | Most recent trade |
| `getTickSize(tokenID)` | Tick size |
| `getNegRisk(tokenID)` | Whether market uses negative risk |
| `getFeeRateBps(tokenID)` | Fee rate in bps |
| `getServerTime()` | Server Unix timestamp |

---

## 5. L1 Methods (Private Key)

| Method | Description |
|--------|-------------|
| `createApiKey(nonce?)` | Create fresh L2 API key |
| `deriveApiKey(nonce?)` | Recover existing key using original nonce |
| `createOrDeriveApiKey(nonce?)` | **Recommended** — derive or create |
| `createOrder(userOrder, options?)` | Create & sign limit order locally |
| `createMarketOrder(userMarketOrder, options?)` | Create & sign market order locally |

---

## 6. L2 Methods (API Credentials)

| Method | Description |
|--------|-------------|
| `createAndPostOrder(userOrder, options?, orderType?)` | Create, sign, and post limit order (single call) |
| `createAndPostMarketOrder(userMarketOrder, options?, orderType?)` | Create, sign, and post market order |
| `postOrder(order, orderType?, postOnly?)` | Post pre-signed order |
| `postOrders(args[])` | Batch post up to **15** orders |
| `cancelOrder(orderID)` | Cancel single order |
| `cancelOrders(orderIDs[])` | Cancel multiple orders |
| `cancelAll()` | Cancel all orders |
| `cancelMarketOrders(payload)` | Cancel by market or token |
| `getOrder(orderID)` | Single order detail |
| `getOpenOrders(params?, only_first_page?)` | All open orders |
| `getTrades(params?, only_first_page?)` | Trade history |
| `getBalanceAllowance(params?)` | Balance & allowance |
| `updateBalanceAllowance(params?)` | Update cached balance |
| `getApiKeys()` | List all API keys |
| `deleteApiKey()` | Revoke current key |
| `getNotifications()` | Get notifications |
| `dropNotifications(params)` | Dismiss notifications |

---

## 7. Order Types

| Type | Behavior |
|------|----------|
| **GTC** | Good-Til-Cancelled — rests on book |
| **GTD** | Good-Til-Date — expires at timestamp |
| **FOK** | Fill-Or-Kill — fill entirely or cancel |
| **FAK** | Fill-And-Kill — fill what's available, cancel rest |

**GTD expiration:** `expiration = now + 60 + N` (1-minute security threshold).

**Post-Only:** Guarantees maker status. Rejected if crosses spread. GTC/GTD only.

### Tick Sizes

| Tick Size | Precision | Examples |
|-----------|-----------|----------|
| `0.1` | 1 decimal | 0.1, 0.2, 0.5 |
| `0.01` | 2 decimals | 0.01, 0.50, 0.99 |
| `0.001` | 3 decimals | 0.001, 0.500, 0.999 |
| `0.0001` | 4 decimals | 0.0001, 0.5000, 0.9999 |
| `0.0025` | 0.25¢ steps | World Cup markets only |

**Always fetch tick size dynamically** — don't assume.

### Order Response Statuses

`live`, `matched`, `delayed`, `unmatched`

### Common Errors

`INVALID_ORDER_MIN_TICK_SIZE`, `INVALID_ORDER_MIN_SIZE`, `INVALID_ORDER_DUPLICATED`, `INVALID_ORDER_NOT_ENOUGH_BALANCE`, `INVALID_ORDER_EXPIRATION`, `INVALID_POST_ONLY_ORDER`, `FOK_ORDER_NOT_FILLED_ERROR`, `ORDER_DELAYED`, `MARKET_NOT_READY`.

---

## 8. Code Examples

### TypeScript

```typescript
// Limit order
const response = await client.createAndPostOrder(
  { tokenID: "TOKEN_ID", price: 0.5, size: 10, side: Side.BUY },
  { tickSize: "0.01", negRisk: false },
  OrderType.GTC,
);

// Market order (FOK BUY)
const buyOrder = await client.createMarketOrder(
  { tokenID: "TOKEN_ID", side: Side.BUY, amount: 100, price: 0.5 },
  { tickSize: "0.01", negRisk: false },
);
await client.postOrder(buyOrder, OrderType.FOK);

// Batch (up to 15)
const orders: PostOrdersArgs[] = [
  { order: await client.createOrder({...}), orderType: OrderType.GTC },
  { order: await client.createOrder({...}), orderType: OrderType.GTC },
];
const response = await client.postOrders(orders);

// Heartbeat (every 5s)
setInterval(async () => {
  const resp = await client.postHeartbeat(heartbeatId);
  heartbeatId = resp.heartbeat_id;
}, 5000);
```

### Python

```python
response = client.create_and_post_order(
    OrderArgs(token_id="TOKEN_ID", price=0.50, size=10, side=BUY),
    options=PartialCreateOrderOptions(tick_size="0.01", neg_risk=False),
    order_type=OrderType.GTC
)

# GTD
expiration = int(time.time()) + 60 + 3600
response = client.create_and_post_order(
    OrderArgs(token_id="TOKEN_ID", price=0.50, size=10, side=BUY, expiration=expiration),
    options=PartialCreateOrderOptions(tick_size="0.01", neg_risk=False),
    order_type=OrderType.GTD
)
```

### Rust

```rust
let order = client.limit_order()
    .token_id("TOKEN_ID".parse()?)
    .price(dec!(0.50))
    .size(dec!(10))
    .side(Side::Buy)
    .build().await?;
let signed = client.sign(&signer, order).await?;
let response = client.post_order(signed).await?;
```

---

## 9. Cancel Orders

| Operation | SDK Method | REST |
|-----------|------------|------|
| Single | `cancelOrder(orderID)` | `DELETE /order` |
| Multiple | `cancelOrders(orderIDs[])` | `DELETE /orders` |
| All | `cancelAll()` | `DELETE /cancel-all` |
| By market | `cancelMarketOrders(payload)` | `DELETE /cancel-market-orders` |

Response: `{ "canceled": ["0x..."], "not_canceled": {} }`

---

## 10. Order Attribution (Builder Code)

Attach `bytes32` builder code to orders for volume credit.

```typescript
const response = await client.createAndPostOrder(
  {
    tokenID: "0x...", price: 0.55, size: 100, side: Side.BUY,
    builderCode: "0xabc123...",
  },
  { tickSize: "0.01", negRisk: false },
  OrderType.GTC,
);
```

Query attributed trades: `getBuilderTrades({ market: "0x..." })`

---

## 11. Fees

### Formula
```
fee = C × feeRate × p × (1 - p)
```
Makers never pay fees. Only takers.

| Category | Taker Fee | Maker Rebate |
|----------|-----------|--------------|
| Crypto | 7% | 20% |
| Sports | 3% | 25% |
| Finance | 4% | 25% |
| Politics | 4% | 25% |
| Geopolitics | **0%** | — |

Fees rounded to 5 decimal places. Min fee: 0.00001 USDC.

---

## 12. Deposit Wallet (New API Users)

See separate skill: `polymarket-deposit-wallets.md`

Deploy: `WALLET-CREATE` → `POST /submit`. Sign batches: EIP-712 with `DepositWallet` domain. Place orders: `signatureType=3` + ERC-7739 wrapping.

---

## 13. Gasless Transactions (Relayer)

**Endpoint:** `https://relayer-v2.polymarket.com`

Operations: wallet deployment, token approvals, CTF split/merge/redeem, transfers.

**Transaction states:** `STATE_NEW` → `STATE_EXECUTED` → `STATE_MINED` → `STATE_CONFIRMED` (terminal). `STATE_FAILED` / `STATE_INVALID` (terminal error).

---

## 14. Bridge (Deposits)

**Endpoint:** `https://bridge.polymarket.com`

`POST /deposit` → get EVM/SVM/BTC addresses → send assets → track via `/status/{address}`.

Large deposits (>$50k): use DeBridge, Across, or Portal.

---

## 15. CTF Token Operations

Binary markets: Yes (redeems $1) and No (redeems $1) ERC1155 tokens.

**Operations:** Split (pUSD → Yes+No), Merge (Yes+No → pUSD), Redeem (winning tokens → pUSD).

Standard markets use `CTF Exchange`. Neg risk (3+ outcomes) use `Neg Risk CTF Exchange`.

---

## 16. Server Infrastructure

- **Primary:** `eu-west-2`
- **Closest non-georestricted:** `eu-west-1`
- Direct co-location via KYC/KYB form.

---

## 17. Common Issues

| Problem | Fix |
|---------|-----|
| L2 AUTH NOT AVAILABLE | Check private key, signature type, funder address |
| Insufficient balance | pUSD must be in funder address, not EOA |
| Insufficient allowance | Approve Exchange contract via relayer |
| Invalid signature | For POLY_1271: use ERC-7739 wrapping |
| Heartbeat timeout | Send heartbeat every 5s |
| Sports order issues | Auto-cancelled at game start; monitor time shifts |