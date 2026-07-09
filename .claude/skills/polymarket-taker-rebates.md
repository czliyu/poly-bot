---
name: polymarket-taker-rebates
description: Polymarket Taker Rebate Program — weighted volume, tiers, rebate percentages, level-up bonuses
version: 1.0.0
source: https://docs.polymarket.com/trading/taker-rebates
---

# Polymarket Taker Rebate Program

Launches **May 28, 2026**. Earn daily pUSD rebates based on taker volume tier.

---

## Weighted Volume (wV)

**Formula:**
```
wV = Trade Size × (1 − Entry Price) × Category Weight × Bonuses
```

Lower entry prices yield more wV for the same dollar amount.

### Category Weights

| Category | Weight |
|----------|--------|
| Sports | 1.0 |
| Politics, Finance, Mentions, Tech | 1.3 |
| Economics, Culture, Weather, Other | 1.7 |
| Crypto | 2.3 |
| Geopolitics | 0 (no wV) |

---

## Tiers & Rebates

| Tier | Name | 30-Day wV | Rebate on Future Trades | One-Time Bonus |
|------|------|-----------|------------------------|----------------|
| 0 | None | < $2,000 | 0% | — |
| 1 | Bronze | $2,000 | 3% | $10 |
| 2 | Silver | $20,000 | 8% | $50 |
| 3 | Gold | $200,000 | 18% | $250 |
| 4 | Platinum | $1,000,000 | 32% | $1,500 |
| 5 | Diamond | $4,000,000 | 44% | $7,500 |
| 6 | Obsidian | $10,000,000+ | 50% | $25,000 |

### Rules

- Rebates apply **only on trades made after** reaching the tier
- Tier recalculates daily at midnight UTC based on trailing 30 days
- Moving up: takes effect at next daily update
- Moving down: short grace period before downgrade
- Payouts: **daily at midnight UTC** in pUSD
- Minimum payout: **$1 accrued**

### What Does NOT Count

- **Maker trades** — compensated via separate Maker Rebates Program
- **Geopolitics** markets — zero wV and no rebate
- **Third-party omnibus wallets** — ineligible

---

## Example

A $50 Crypto trade at 5¢ entry price:
```
wV = $50 × (1 − 0.05) × 2.3 = $109.25
```

Same $50 at 50¢ entry:
```
wV = $50 × (1 − 0.50) × 2.3 = $57.50
```