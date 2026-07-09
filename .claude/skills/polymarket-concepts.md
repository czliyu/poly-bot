---
name: polymarket-concepts
description: Core Polymarket concepts — markets, events, tokens, order lifecycle, positions, and pricing
version: 1.0.0
source: https://docs.polymarket.com/concepts/
---

# Polymarket Core Concepts

---

## Markets & Events

### Market

A market is the core tradable unit — a single binary question with Yes/No outcomes.

**Identifiers:**
- **Condition ID:** Unique identifier for the market's condition in the CTF contracts
- **Question ID:** Hash of the market question used for UMA resolution
- **Token IDs:** ERC1155 identifiers — one for Yes, one for No

Markets can only trade via CLOB if `enableOrderBook` is true.

### Event

An event is a container that groups related markets.

- **Single-market event:** One question, one market (e.g., "Will Bitcoin reach $100k?")
- **Multi-market event:** Multiple mutually exclusive markets (e.g., "Who will win the election?" with per-candidate markets)

### Data Model

```
Event (slug, title, active, closed, volume, liquidity)
  └── Markets[] (conditionId, question, outcomes, outcomePrices, tokenIds, clobTokenIds, active, closed)
        └── Tokens (Yes = $1, No = $1)
```

---

## Outcome Tokens & Positions

### ERC1155 Tokens (CTF)

Every binary market has two ERC1155 tokens:
- **Yes token** — Redeems for $1.00 pUSD if the event occurs
- **No token** — Redeems for $1.00 pUSD if the event does not occur

Tokens are fully collateralized — every Yes/No pair is backed by exactly $1.00 pUSD in the CTF contract.

### Token ID Computation

```
1. Condition ID  = getConditionId(oracle, questionId, outcomeSlotCount)
2. Collection ID = getCollectionId(parentCollectionId, conditionId, indexSet)
3. Position ID   = getPositionId(collateralToken, collectionId)
```

- Parent collection for binary markets: `bytes32(0)`
- Index set: `1` for Yes, `2` for No
- You can also look up token IDs directly via the Gamma API

### Four Core Operations

| Operation | Description |
|-----------|-------------|
| **Split** | Convert pUSD into Yes + No token pairs |
| **Trade** | Buy/sell outcome tokens on the CLOB |
| **Merge** | Convert Yes + No pairs back to pUSD |
| **Redeem** | Exchange winning tokens for pUSD after resolution |

### Position Value

```
Position value = Token balance × Current price
```

Example: 100 Yes tokens at $0.75 = $75 total value.

### Standard vs Neg Risk Markets

| Aspect | Standard | Neg Risk |
|--------|----------|----------|
| CTF Contract | ConditionalTokens | ConditionalTokens |
| Exchange | CTF Exchange | Neg Risk CTF Exchange |
| `negRisk` flag | false | true |

Neg risk markets (3+ outcomes) require an additional conversion operation.

---

## Order Lifecycle

### Architecture

Hybrid model: orders created off-chain, matched by central operator, settled on-chain via Exchange contract on Polygon.

### Order Types

| Type | Behavior |
|------|----------|
| GTC | Good Till Cancelled — rests on book until filled or cancelled |
| GTD | Good Till Date — auto-expires at timestamp |
| FOK | Fill Or Kill — fill entirely or cancel |
| FAK | Fill And Kill — fill what's available, cancel rest |
| Post-Only | Only rests on book; rejected if it would cross the spread |

### Lifecycle Stages

1. **Create & Sign** — Build order (token ID, side, price, size, expiration, timestamp) and sign with private key (EIP-712)
2. **Submit to CLOB** — Validate signature, balance, allowance, tick size
3. **Match or Rest** — Three paths:
   - **No delay, immediate match** — Marketable order on non-delay market
   - **Taker delay (250ms)** — Crypto/finance up/down markets. Check `itode: true` via `getClobMarketInfo()`
   - **Sports/game delay** — Configured delay window. During delay, order **cannot be cancelled**
   - If not marketable: rests on the book
4. **Settlement** — Exchange contract verifies signatures, transfers tokens and pUSD atomically
5. **Confirmation** — Trade achieves finality on Polygon

### Order Statuses

| Status | Description |
|--------|-------------|
| `live` | Resting on the book |
| `matched` | Matched immediately |
| `delayed` | In delay window |
| `unmatched` | Delay expired without match |

### Trade Statuses

`MATCHED` → `MINED` → `CONFIRMED` (success)
`RETRYING` → `FAILED` (terminal failure)

### Maker vs Taker

| Role | Liquidity | Price |
|------|-----------|-------|
| Maker | Adds liquidity | Receives rebate |
| Taker | Removes liquidity | Pays fee |

Price improvement always flows to the taker.

### Order Size Constraint

```
maxOrderSize = balance − Σ(openOrderSize − filledAmount)
```

---

## Prices & Orderbook

### Orderbook

The orderbook shows all resting bid and ask orders for a token, sorted by price (bids highest first, asks lowest first).

### Midpoint

```
midpoint = (best bid + best ask) / 2
```

This is the price shown on Polymarket as the implied probability. If the spread is wider than $0.10, the last traded price is shown instead.

### Spread

```
spread = best ask − best bid
```

Tighter spreads indicate more liquid markets.

### Price History

Available over intervals: `1h`, `6h`, `1d`, `1w`, `1m`, `max`. Or use absolute `startTs`/`endTs` (mutually exclusive with interval).

---

## pUSD

pUSD (Polymarket USD) is the trading collateral on Polygon. USDC and USDC.e are converted to pUSD automatically via the Collateral Onramp.

**pUSD Contract:** `0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB`

---

## Resolution

Markets are resolved via UMA's Optimistic Oracle. The UMA voter determines the outcome based on the resolution source. Winning tokens redeem for $1 each. Losing tokens become worthless.

**Holding rewards:** 4.00% annualized on eligible positions. Random sampling once per hour, distributed daily. Subject to change.