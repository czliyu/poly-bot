---
name: polymarket-bridge-api
description: Complete Polymarket Bridge API reference — deposit, withdraw, quote, supported assets, status tracking
version: 1.0.0
source: https://docs.polymarket.com/api-spec/bridge-openapi.yaml
---

# Polymarket Bridge API

**Base URL:** `https://bridge.polymarket.com`

Bridge API for deposits and withdrawals. Powered by fun.xyz. Converts USDC/USDC.e to pUSD automatically via Collateral Onramp.

**Optional header:** `X-Builder-Code` (`bytes32` hex, `0x` + 64 hex chars) for builder attribution.

---

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/supported-assets` | List supported chains, tokens, minimums |
| POST | `/quote` | Get bridge/swap quote with fee breakdown |
| POST | `/deposit` | Generate bridge addresses for depositing |
| POST | `/withdraw` | Generate bridge addresses for withdrawing |
| GET | `/status/{address}` | Query transaction history and status |

---

## Supported Assets

**`GET /supported-assets`**

Returns `{ supportedAssets: [{ chainId, chainName, token: { name, symbol, address, decimals }, minCheckoutUsd }] }`

Use this to verify token support and minimum deposit amounts before sending.

---

## Quote

**`POST /quote`**

**Request:**
```json
{
  "fromAmountBaseUnit": "10000000",
  "fromChainId": "137",
  "fromTokenAddress": "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
  "recipientAddress": "0x17eC161f126e82A8ba337f4022d574DBEaFef575",
  "toChainId": "137",
  "toTokenAddress": "0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB"
}
```

**Response:** `{ quoteId, estCheckoutTimeMs, estInputUsd, estOutputUsd, estToTokenBaseUnit, estFeeBreakdown: { appFeePercent, appFeeUsd, fillCostPercent, fillCostUsd, gasUsd, maxSlippage, minReceived, swapImpact, swapImpactUsd, totalImpact, totalImpactUsd } }`

---

## Deposit

**`POST /deposit`**

**Request:**
```json
{
  "address": "0x56687bf447db6ffa42ffe2204a05edaa20f55839"
}
```

**Response (201):**
```json
{
  "address": {
    "evm": "0x23566f8b2E82aDfCf01846E54899d110e97AC053",
    "svm": "CrvTBvzryYxBHbWu2TiQpcqD5M7Le7iBKzVmEj3f36Jb",
    "btc": "bc1q8eau83qffxcj8ht4hsjdza3lha9r3egfqysj3g"
  },
  "note": "Check supported-assets for supported chains and tokens"
}
```

### Bridge Address Types

| Type | Source Chains |
|------|---------------|
| `evm` | Ethereum, Arbitrum, Base, Optimism, Polygon, others |
| `svm` | Solana |
| `btc` | Bitcoin |
| `tvm` | Tron |

Each address is unique to your wallet. Only send supported assets to the matching address type.

---

## Withdraw

**`POST /withdraw`**

**Request:**
```json
{
  "address": "0x9156dd10bea4c8d7e2d591b633d1694b1d764756",
  "toChainId": "1",
  "toTokenAddress": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  "recipientAddr": "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
}
```

---

## Transaction Status

**`GET /status/{address}`**

Returns `{ transactions: [{ fromChainId, fromTokenAddress, fromAmountBaseUnit, toChainId, toTokenAddress, status, txHash, createdTimeMs }] }`

### Status Enums

| Status | Description |
|--------|-------------|
| `DEPOSIT_DETECTED` | Funds received by bridge |
| `PROCESSING` | Being processed |
| `ORIGIN_TX_CONFIRMED` | Source chain confirmed |
| `SUBMITTED` | Submitted to destination |
| `COMPLETED` | Done (txHash available) |
| `FAILED` | Failed |

For stuck/failed transactions, contact fun.xyz support at `https://intercom.help/funxyz/en/articles/10732578-contact-us`.

---

## Deposit Flow

1. `POST /deposit` with your wallet address → get bridge addresses
2. Check `/supported-assets` for token/chain support
3. Send assets to the correct bridge address for your source chain
4. Track via `/status/{address}`

### Large Deposits (>$50,000)

For non-Polygon origins, use third-party bridges for better rates:
- [DeBridge](https://app.debridge.finance/)
- [Across](https://app.across.to/bridge)
- [Portal](https://portalbridge.com/)

Bridge directly to your Polymarket USDC (Polygon) bridge address.

### Warning

Sending unsupported tokens may cause **irrecoverable loss**. Always verify against `/supported-assets`. Wrong-token recovery: `https://recovery.polymarket.com/`