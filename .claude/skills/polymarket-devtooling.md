---
name: polymarket-devtooling
description: Polymarket developer tooling, SDKs, quickstart, and client libraries reference
version: 1.0.0
source: https://docs.polymarket.com/dev-tooling
---

# Polymarket Developer Tooling

---

## Quickstart

### Step 1: Install SDK

| Language | Command |
|----------|---------|
| TypeScript | `npm install @polymarket/clob-client-v2 viem` |
| Python | `pip install py-clob-client-v2` |
| Rust | `cargo add polymarket_client_sdk_v2 --features clob` |

### Step 2: Set Up Client

**TypeScript:**
```typescript
import { ClobClient, SignatureTypeV2 } from "@polymarket/clob-client-v2";
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const HOST = "https://clob.polymarket.com";
const CHAIN_ID = 137;
const account = privateKeyToAccount(process.env.PRIVATE_KEY as `0x${string}`);
const signer = createWalletClient({ account, transport: http() });

const tempClient = new ClobClient({ host: HOST, chain: CHAIN_ID, signer });
const apiCreds = await tempClient.createOrDeriveApiKey();

const client = new ClobClient({
  host: HOST, chain: CHAIN_ID, signer, creds: apiCreds,
  signatureType: SignatureTypeV2.POLY_1271,
  funderAddress: process.env.DEPOSIT_WALLET_ADDRESS!,
});
```

**Python:**
```python
from py_clob_client_v2 import ClobClient, SignatureTypeV2

temp_client = ClobClient(HOST, key=PRIVATE_KEY, chain_id=CHAIN_ID)
api_creds = temp_client.create_or_derive_api_key()

client = ClobClient(
    HOST, key=PRIVATE_KEY, chain_id=CHAIN_ID,
    creds=api_creds, signature_type=SignatureTypeV2.POLY_1271,
    funder=DEPOSIT_WALLET_ADDRESS,
)
```

**Rust:**
```rust
use polymarket_client_sdk_v2::POLYGON;
use polymarket_client_sdk_v2::auth::{LocalSigner, Signer};
use polymarket_client_sdk_v2::clob::{Client, Config, types::SignatureType};

let signer = LocalSigner::from_str(&private_key)?.with_chain_id(Some(POLYGON));
let client = Client::new("https://clob.polymarket.com", Config::default())?
    .authentication_builder(&signer)
    .funder(deposit_wallet)
    .signature_type(SignatureType::Poly1271)
    .authenticate()
    .await?;
```

### Step 3: Place an Order

```typescript
const response = await client.createAndPostOrder(
  { tokenID: "YOUR_TOKEN_ID", price: 0.5, size: 10, side: Side.BUY },
  { tickSize: "0.01", negRisk: false },
  OrderType.GTC,
);
```

### Step 4: Check Orders

```typescript
const openOrders = await client.getOpenOrders();
const trades = await client.getTrades();
await client.cancelOrder(response.orderID);
```

---

## SDK Roadmap

1. **Beta** — TypeScript and Python unified SDKs (current)
2. **Stable** — Hardened with migration path from legacy SDKs
3. **Unified API** — Cohesive surface across all developer interfaces
4. **Rust SDK** — Systems-level and backend-service integrations
5. **React SDK** — Frontend tooling for React apps

---

## Client Libraries

### CLOB Clients

| Language | Package | Repository |
|----------|---------|------------|
| TypeScript | `@polymarket/clob-client-v2` | [GitHub](https://github.com/Polymarket/clob-client-v2) |
| Python | `py-clob-client-v2` | [GitHub](https://github.com/Polymarket/py-clob-client-v2) |
| Rust | `polymarket_client_sdk_v2` | [GitHub](https://github.com/Polymarket/rs-clob-client-v2) |

### Relayer Clients

| Language | Package | Repository |
|----------|---------|------------|
| TypeScript | `@polymarket/builder-relayer-client` | [GitHub](https://github.com/Polymarket/builder-relayer-client) |
| Python | `py-builder-relayer-client` | [GitHub](https://github.com/Polymarket/py-builder-relayer-client) |

### Code Examples

`github.com/Polymarket/examples` — Python and TypeScript examples for CTF operations, split/merge/redeem, and trading.

---

## Documentation Index

Full docs index: `https://docs.polymarket.com/llms.txt`

Use this to discover all available pages before exploring further.