---
name: polymarket-market-makers
description: Complete Polymarket Market Maker reference — quoting, inventory, liquidity rewards, maker rebates, combos
version: 1.0.0
source: https://docs.polymarket.com/market-makers/
---

# Polymarket Market Makers

A market maker provides liquidity by continuously posting bid and ask orders, earning the spread as compensation.

---

## Getting Started

### 1. Deposit pUSD

| Method | Use Case |
|--------|----------|
| Bridge API | Automated deposits from other chains |
| Direct Polygon transfer | If pUSD already on Polygon |
| Cross-chain bridge | Large deposits (>$50k from Ethereum) |

### 2. Deploy a Wallet

| Type | Gas | Notes |
|------|-----|-------|
| EOA | You pay | Standard wallet |
| Deposit Wallet | Gasless (relayer) | **Recommended for new API users** — `POLY_1271` signatures |
| Safe | Gasless (relayer) | Existing Safe users, batched transactions |

### 3. Approve Tokens

| Token | Spender | Purpose |
|-------|---------|---------|
| pUSD | CTF Contract | Split pUSD into outcome tokens |
| CTF (outcome tokens) | CTF Exchange | Trade outcome tokens |
| CTF (outcome tokens) | Neg Risk CTF Exchange | Trade neg-risk tokens |

**Contract addresses:**
- pUSD: `0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB`
- CTF: `0x4D97DCd97eC945f40cF65F87097ACe5EA0476045`
- CTF Exchange: `0xE111180000d2663C0091e4f400237545B87B996B`
- Neg Risk CTF Exchange: `0xe2222d279d744050d28e00520010520000310F59`

### 4. Generate API Credentials

Use `createOrDeriveApiKey()` from the CLOB SDK with your private key on chain 137.

---

## Trading

### Two-Sided Quoting

Post bids and asks around a fair value using `createAndPostOrder()`. Use `postOrders()` for batch quoting (up to 15 orders per call).

### Order Types

| Type | Use |
|------|-----|
| GTC | Default passive quoting |
| GTD | Auto-expire before known events |
| FOK | Aggressive all-or-nothing rebalancing |
| FAK | Rebalancing where partial fills acceptable |

### Best Practices

- **Quote both sides** — maximizes eligibility for liquidity rewards
- **Skew on inventory** — adjust prices relative to current position
- **Cancel stale quotes** — immediately when conditions shift
- **Use GTD for events** — avoid stale risk around catalysts
- **Batch orders** — `postOrders()` for multi-level quoting
- **WebSocket for data** — real-time feeds, not polling

### Risk Controls

1. **Size limits** — check balances before quoting
2. **Price guards** — validate against midpoint, reject outliers
3. **Kill switch** — `cancelAll()` on errors or position breaches
4. **Monitor fills** — WebSocket user channel for real-time fill notifications

---

## Inventory Management

All operations are gasless via the Relayer Client.

### Split (pUSD → YES + NO)

```typescript
const splitTx = {
  to: "0xAdA100Db00Ca00073811820692005400218FcE1f", // CTF Collateral Adapter
  data: encodeFunctionData({
    abi: [splitPositionAbi],
    functionName: "splitPosition",
    args: [pUSD, HashZero, conditionId, [1, 2], amount],
  }),
  value: "0",
};
await client.execute([splitTx], "Split pUSD");
```

### Merge (YES + NO → pUSD)

Same contract, function `mergePositions`, identical parameters. Reverses a split.

### Redeem (After Resolution)

```typescript
const redeemTx = {
  to: CTF_ADDRESS,
  data: encodeFunctionData({
    abi: [redeemPositionsAbi],
    functionName: "redeemPositions",
    args: [collateralToken, parentCollectionId, conditionId, indexSets],
  }),
  value: "0",
};
await client.execute([redeemTx], "Redeem positions");
```

### Neg Risk Markets

Use `Neg Risk CTF Collateral Adapter` (`0xadA2005600Dec949baf300f4C6120000bDB6eAab`) instead of the standard adapter.

### Batch Operations

Multiple inventory operations can be bundled in a single `client.execute([tx1, tx2], "desc")` call.

---

## Liquidity Rewards

### Scoring Formula

```
S(v,s) = ((v-s)/v)² × b
```

Where `v` = max allowable spread, `s` = actual spread, `b` = in-game multiplier.

**Side scores:** Q₁ (bids on m + asks on m') and Q₂ (asks on m + bids on m'), recalculated every minute via random sampling.

**Two-sidedness boost:** Midpoint in [0.10, 0.90] allows single-sided at reduced rate (÷3). Below 0.10 or above 0.90: must be double-sided.

**Normalization:** Q_min normalized against all makers per minute sample, summed across 10,080 samples/week, then normalized for final reward share.

### World Cup 2026 Incentives (June 11 – July 19, 2026)

| Stage | Pre $/Game | Live $/Game | Total $/Game |
|-------|-----------|-------------|--------------|
| Group Stage | $2,139 | $3,971 | $6,110 |
| Group Stage — Marquee | $3,754 | $6,971 | $10,725 |
| Round of 32 | $4,778 | $8,872 | $13,650 |
| Round of 16 | $6,370 | $11,830 | $18,200 |
| Quarterfinals | $9,442 | $17,533 | $26,975 |
| Semifinals | $13,423 | $24,927 | $38,350 |
| Final | $18,200 | $33,800 | $52,000 |

---

## Maker Rebates

Daily USDC rebates funded by taker fees. Minimum payout: $1.

| Category | Maker Rebate |
|----------|-------------|
| Crypto | 20% |
| Sports | 25% |
| Finance | 25% |
| Politics | 25% |
| Geopolitics | — (fee-free) |

**Formula:** `rebate = (your_fee_equivalent / total_fee_equivalent) × rebate_pool`

Per-market computation — you only compete against other makers in the same market.

**Fee equivalent:** `C × feeRate × p × (1 - p)`, same as taker fee formula.

---

## Combo Markets

### Query Combo-Enabled Markets

**REST:** `GET https://combos-rfq-api.polymarket.com/v1/rfq/combo-markets?limit=50`

**TypeScript:**
```typescript
const paginator = client.listComboMarkets({ pageSize: 50 });
for await (const page of paginator) {
  // page.items: ComboMarket[]
}
```

### ComboMarket Structure

```typescript
type ComboMarket = {
  id: MarketId;
  conditionId: CtfConditionId;
  slug: string;
  title: string;
  outcomes: {
    yes: { label: string; positionId: PositionId; price: DecimalString; };
    no:  { label: string; positionId: PositionId; price: DecimalString; };
  };
  image: string;
  volume: number;
  tags: string[];
};
```

### Build Offline Index

```typescript
for await (const page of client.listMarkets({ closed: false })) {
  for (const market of page.items) {
    for (const positionId of market.positionIds) {
      marketByPositionId.set(positionId, market);
    }
  }
}
```

### Combo Positions (Data API)

```bash
curl -G "https://data-api.polymarket.com/v1/positions/combos" \
  --data-urlencode "user=<maker_address>" \
  --data-urlencode "limit=50" \
  --data-urlencode "status=OPEN"
```

Each leg: `leg_position_id`, `leg_condition_id`, `leg_outcome_index` (0=YES, 1=NO), `leg_outcome_label`, `leg_current_price`, `market` (nested metadata).