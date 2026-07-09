---
name: polymarket-relayer
description: Complete Polymarket Relayer API reference — gasless transactions, wallet deployment, approvals, CTF operations
version: 1.0.0
source: https://docs.polymarket.com/api-spec/relayer-openapi.yaml
---

# Polymarket Relayer API

**Base URL:** `https://relayer-v2.polymarket.com`

Executes onchain operations on Polygon without holding POL for gas. Relayer acts as transaction sponsor.

---

## Authentication

Two auth mechanisms (mutually exclusive):

### Builder API Key Auth

| Header | Description |
|--------|-------------|
| `POLY_BUILDER_API_KEY` | Builder API key |
| `POLY_BUILDER_TIMESTAMP` | Unix timestamp |
| `POLY_BUILDER_PASSPHRASE` | Passphrase |
| `POLY_BUILDER_SIGNATURE` | HMAC-SHA256 signature |

### Relayer API Key Auth

| Header | Description |
|--------|-------------|
| `RELAYER_API_KEY` | API key |
| `RELAYER_API_KEY_ADDRESS` | Address that owns the key |

**Key limit:** Every address can create a maximum of 100 keys.

---

## SDK Installation

| Language | Package |
|----------|---------|
| TypeScript | `npm install @polymarket/builder-relayer-client` |
| Python | `pip install py-builder-relayer-client` |

### TypeScript Client Setup

```typescript
import { RelayClient } from "@polymarket/builder-relayer-client";

const client = new RelayClient({
  host: "https://relayer-v2.polymarket.com/",
  chain: 137,
  signer: wallet,
  relayerApiKey: process.env.RELAYER_API_KEY!,
  relayerApiKeyAddress: process.env.RELAYER_API_KEY_ADDRESS!,
});
```

### Python Client Setup

```python
from py_builder_relayer_client.client import RelayClient
client = RelayClient(
    host="https://relayer-v2.polymarket.com",
    chain=137,
    signer=PRIVATE_KEY,
    relayer_api_key=RELAYER_API_KEY,
    relayer_api_key_address=RELAYER_API_KEY_ADDRESS,
)
```

---

## REST Endpoints

### Submit Transaction

**`POST /submit`**

**Auth:** Builder API key or Relayer API key

**Request:**
```json
{
  "from": "0x...",
  "to": "0x...",
  "proxyWallet": "0x...",
  "data": "0x...",
  "nonce": "0",
  "signature": "0x...",
  "signatureParams": {
    "gasPrice": "...",
    "operation": "...",
    "safeTxnGas": "...",
    "baseGas": "...",
    "gasToken": "0x...",
    "refundReceiver": "0x..."
  },
  "type": "SAFE"
}
```

`type` is `SAFE` or `PROXY`. Returns `{ transactionID, state: "STATE_NEW" }`.

### Get Transaction

**`GET /transaction?id={uuid}`**

**Auth:** None

Returns array of `RelayerTransaction`:
- `transactionID`, `transactionHash` (onchain, available once confirmed), `from`, `to`, `proxyAddress`, `data`, `nonce`, `value`, `signature`, `state`, `type`, `owner`, `metadata`, `createdAt`, `updatedAt`

### Get Recent Transactions

**`GET /transactions`**

**Auth:** Builder API key or Relayer API key

Returns array of `RelayerTransaction` for the authenticated user.

### Get Nonce

**`GET /nonce?address=0x...&type=PROXY`**

**Auth:** None

Returns `{ nonce: "31" }`. `type` is `PROXY` or `SAFE`.

### Get Relayer Address & Nonce

**`GET /relay-payload?address=0x...&type=PROXY`**

**Auth:** None

Returns `{ address, nonce }`.

### Check Wallet Deployed

**`GET /deployed?address=0x...&type=SAFE`**

**Auth:** None

Returns `{ deployed: boolean }`. `type` is `SAFE` (default) or `WALLET` (deposit wallet).

### List API Keys

**`GET /relayer/api/keys`**

**Auth:** Gamma auth or Relayer API key auth

Returns array of `{ apiKey, address, createdAt, updatedAt }`.

---

## Transaction States

| State | Terminal | Description |
|-------|----------|-------------|
| `STATE_NEW` | No | Received by relayer |
| `STATE_EXECUTED` | No | Submitted onchain |
| `STATE_MINED` | No | Included in a block |
| `STATE_CONFIRMED` | Yes | Finalized successfully |
| `STATE_FAILED` | Yes | Failed permanently |
| `STATE_INVALID` | Yes | Rejected as invalid |

---

## SDK Usage (TypeScript)

### Execute Transaction

```typescript
interface Transaction {
  to: string;
  data: string;
  value: string; // Usually "0"
}

const response = await client.execute(transactions, "Description");
const result = await response.wait();
```

### Token Approval

```typescript
import { encodeFunctionData, maxUint256 } from "viem";

const pUSD = "0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB";
const CTF = "0x4D97DCd97eC945f40cF65F87097ACe5EA0476045";

const approveTx = {
  to: pUSD,
  data: encodeFunctionData({
    abi: [{
      name: "approve", type: "function",
      inputs: [
        { name: "spender", type: "address" },
        { name: "amount", type: "uint256" },
      ],
      outputs: [{ type: "bool" }],
    }],
    functionName: "approve",
    args: [CTF, maxUint256],
  }),
  value: "0",
};
const response = await client.execute([approveTx], "Approve pUSD for CTF");
await response.wait();
```

### Redeem Positions

```typescript
const redeemTx = {
  to: CTF_ADDRESS,
  data: encodeFunctionData({
    abi: [{
      name: "redeemPositions", type: "function",
      inputs: [
        { name: "collateralToken", type: "address" },
        { name: "parentCollectionId", type: "bytes32" },
        { name: "conditionId", type: "bytes32" },
        { name: "indexSets", type: "uint256[]" },
      ],
      outputs: [],
    }],
    functionName: "redeemPositions",
    args: [collateralToken, parentCollectionId, conditionId, indexSets],
  }),
  value: "0",
};
const response = await client.execute([redeemTx], "Redeem positions");
await response.wait();
```

### Batch Transactions

```typescript
const response = await client.execute(
  [approveTx, transferTx],
  "Approve and transfer",
);
await response.wait();
```

Batching reduces latency and ensures all transactions succeed or fail together.

---

## Wallet Types

| Type | Setup | Use Case |
|------|-------|----------|
| Deposit Wallet | `deployDepositWallet()` | New API users (recommended) |
| Safe | `deploy()` before first tx | Existing Safe integrations |
| Proxy | Auto-deploys on first tx | Existing Polymarket.com proxy users |

---

## Operations (Gas Paid by Polymarket)

| Operation | Description |
|-----------|-------------|
| Wallet deployment | Deploy deposit wallets |
| Token approvals | Approve contracts to spend pUSD or tokens |
| CTF operations | Split, merge, redeem positions |
| Transfers | Move tokens between addresses |