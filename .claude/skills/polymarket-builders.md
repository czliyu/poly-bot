---
name: polymarket-builders
description: Complete Polymarket Builders Program reference — fees, tiers, API keys, attribution, leaderboard
version: 1.0.0
source: https://docs.polymarket.com/builders/
---

# Polymarket Builders Program

A builder is any person, group, or organization that channels user orders to Polymarket through their own platform.

---

## Core Benefits

- **Gasless transactions** — All onchain operations via relayer with zero gas fees
- **Order attribution** — Builder codes serialized onchain for volume credit
- **Builder fees** — Charge your own maker/taker fees on top of platform fees
- **Leaderboard** — Public at `builders.polymarket.com`

---

## Getting Started

1. Visit `polymarket.com/settings?tab=builder` and copy your builder code (`bytes32`)
2. Attach `builderCode` to every order via `createAndPostOrder()`
3. Use Relayer Client for gasless transactions
4. Monitor via Builder Leaderboard

### Bridge Attribution

Pass `X-Builder-Code` header on `POST /deposit` and `POST /withdraw` bridge endpoints.

---

## Builder Fees

Builders can configure two fee rates on their profile:

| Fee | Default | Max | Granularity |
|-----|---------|-----|-------------|
| Taker fee | 0 bps | **100 bps (1%)** | 1 bp |
| Maker fee | 0 bps | **50 bps (0.5%)** | 1 bp |

**Formula:** `builder_fee = notional × fee_rate_bps / 10000`

**Rate change policy:** 1 change per 7 days, 3-day advance notice, 1 pending change at a time.

Maker and taker sides of a single trade can have different builder codes with different rates.

### SDK Integration

Pass `builderCode` per order, or set `builderConfig: { builderCode }` once at client construction.

```typescript
const response = await client.createAndPostOrder(
  {
    tokenID: "0x...", price: 0.55, size: 100, side: Side.BUY,
    builderCode: process.env.POLY_BUILDER_CODE!,
  },
  { tickSize: "0.01", negRisk: false },
);
```

```python
response = client.create_and_post_order(
    OrderArgs(token_id="0x...", price=0.55, size=100, side=BUY,
              builder_code=os.environ["POLY_BUILDER_CODE"]),
    options=PartialCreateOrderOptions(tick_size="0.01", neg_risk=False),
)
```

---

## Tiers

| Feature | Unverified | Verified | Partner |
|---------|-----------|----------|---------|
| Daily Relayer Tx Limit | 100/day | 10,000/day | Unlimited |
| API Rate Limits | Standard | Standard | Highest |
| Gasless Trading | ✅ | ✅ | ✅ |
| Order Attribution | ✅ | ✅ | ✅ |
| Builder Fees | ✅ | ✅ | ✅ |
| Leaderboard Visibility | ❌ | ✅ | ✅ |
| Telegram Channel | ❌ | ✅ | ✅ |
| Engineering Support | ❌ | Standard | Elevated |
| Marketing Support | ❌ | Standard | Elevated |
| Priority Access | ❌ | ❌ | ✅ |

### Upgrade Path

1. Build on Unverified tier
2. Generate volume
3. Email `builder@polymarket.com` with Builder API Key + use case
4. Get approved (response within a few business days)

### Overage

If exceeding daily limit, relay requests return errors. For personal wallet use only, get a Relayer API key from `polymarket.com/settings?tab=api-keys` for unlimited relay.

---

## API Keys

### Builder API Key (for Relayer and Builder endpoints)

Created via `POST /auth/builder-api-key` (L2 auth) or at `polymarket.com/settings?tab=builder`.

| Header | Description |
|--------|-------------|
| `POLY_BUILDER_API_KEY` | Builder API key |
| `POLY_BUILDER_TIMESTAMP` | Unix timestamp |
| `POLY_BUILDER_PASSPHRASE` | Passphrase |
| `POLY_BUILDER_SIGNATURE` | HMAC-SHA256 |

### Relayer API Key (for gasless transactions)

| Header | Description |
|--------|-------------|
| `RELAYER_API_KEY` | API key |
| `RELAYER_API_KEY_ADDRESS` | Address that owns the key |

**Key limit:** 100 keys per address.

---

## Leaderboard

| Method | Path | Description |
|--------|------|-------------|
| `GET /v1/builders/leaderboard` | Data API | Aggregated builder leaderboard (`timePeriod`: `DAY`, `WEEK`, `MONTH`, `ALL`) |
| `GET /v1/builders/volume` | Data API | Daily builder volume time-series |

**Leaderboard entry:** `rank`, `builder`, `builderCode`, `volume`, `activeUsers`, `verified`, `builderLogo`

---

## CLOB Builder Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET /builder/trades` | CLOB | L2 | Get trades attributed to builder code |
| `POST /auth/builder-api-key` | CLOB | L2 | Create builder API key |
| `GET /auth/builder-api-key` | CLOB | L2 | List builder API keys |

---

## Demo Applications

| Wallet Type | Repository |
|-------------|------------|
| Wagmi + Safe | `github.com/Polymarket/wagmi-safe-builder-example` |
| Privy + Safe | `github.com/Polymarket/privy-safe-builder-example` |
| Magic Link + Safe | `github.com/Polymarket/magic-safe-builder-example` |
| Turnkey + Safe | `github.com/Polymarket/turnkey-safe-builder-example` |
| Magic Link + Proxy | `github.com/Polymarket/magic-proxy-builder-example` |

Each demo covers: authentication, wallet operations (deploy, approve, CTF), trading (CLOB client, order placement, attribution), and market discovery. Verified+ builders get Telegram channel + dedicated engineering support.