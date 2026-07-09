---
name: polymarket-advanced
description: Polymarket advanced concepts — negative risk markets, augmented neg risk, conversion mechanics
version: 1.0.0
source: https://docs.polymarket.com/advanced/neg-risk
---

# Polymarket Advanced: Negative Risk Markets

Negative risk is a mechanism for multi-outcome prediction events where only one outcome can ultimately win. Creates capital efficiency by linking positions across outcomes through a **conversion** operation.

---

## Conversion Mechanics

A **No share** in any market can be transformed into **1 Yes share in every other market** via the Neg Risk Adapter contract.

**Example:** With outcomes Trump, Harris, and Other: holding 1 No on "Other" converts into 1 Yes on Trump + 1 Yes on Harris.

Betting *against* one outcome is economically identical to betting *for* all the rest.

---

## Identifying Neg Risk Markets

The Gamma API exposes a `negRisk` boolean at both event and market level. When placing orders, set `negRisk: true` in order options.

**Contracts:**
- Neg Risk CTF Exchange: `0xe2222d279d744050d28e00520010520000310F59`
- Neg Risk Adapter: `0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296`
- Neg Risk CTF Collateral Adapter: `0xadA2005600Dec949baf300f4C6120000bDB6eAab`

---

## Augmented Negative Risk

Handles situations where outcomes arise after trading starts (e.g., new candidate entering a race).

### Outcome Types

| Type | Role |
|------|------|
| **Named outcomes** | Known outcomes (e.g., "Trump") |
| **Placeholder outcomes** | Reserved slots clarified later via bulletin board |
| **Explicit Other** | Catches anything not named or placeholder |

### How Clarification Works

Event launches with named outcomes, placeholders, and "Other." When a new outcome emerges, a placeholder is clarified via the bulletin board, and "Other's" definition narrows.

### Critical Trading Rules

- **Only trade named outcomes** — ignore placeholders until named or resolution
- Polymarket UI hides unnamed outcomes
- If winning outcome is not named at resolution, resolves to "Other"
- Avoid trading "Other" directly — its definition shifts when placeholders get clarified
- Identify via `enableNegRisk` + `negRiskAugmented` both true in API

### SDK

Regardless of variant, always set `negRisk: true` in order options.

---

## Combo Markets

See separate skill: `polymarket-market-makers.md` (Combo Markets section)

Combo markets use a **CombinatorialModule** (proxy: `0x30000034706C7d8e12009DAB006Be20000c031A8`) and the **PositionManager** (proxy: `0x006F54F7f9A22e0000CC2AB60031000000ae9fEF`).

Query combo-enabled markets: `GET https://combos-rfq-api.polymarket.com/v1/rfq/combo-markets`