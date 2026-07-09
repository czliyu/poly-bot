---
name: polymarket-deposit-wallets
description: Complete reference for Polymarket deposit wallet operations — relayer, CLOB, signing, and deployment
version: 1.0.0
source: https://docs.polymarket.com/trading/deposit-wallets
---

# Polymarket Deposit Wallets Reference

Deposit wallets are per-user ERC-1967 proxy contracts (BeaconProxy for new wallets, UUPS for legacy) holding pUSD and conditional tokens on-chain. The owner or session signer signs two different payload types:
1. A **deposit wallet Batch** for on-chain calls — submitted as a `WALLET` transaction to the relayer
2. A **CLOB order** with `signatureType = 3`, validated via ERC-1271 on the deposit wallet

**These signatures are not interchangeable.**

---

## 1. Authentication

| System | Auth Method |
|--------|-------------|
| Relayer `/submit` | Builder API key + secret + passphrase |
| Relayer `/nonce` | Relayer-specific auth |
| CLOB `/order` | CLOB API key + secret + passphrase |
| CLOB `/balance-allowance/update` | CLOB L1/L2 auth headers |

**Do not reuse relayer credentials as CLOB auth.**

---

## 2. Deploy a Deposit Wallet (`WALLET-CREATE`)

**Endpoint:** `POST /submit`

```json
{
  "type": "WALLET-CREATE",
  "from": "0xOwnerAddress",
  "to": "0x00000000000Fb5C9ADea0298D729A0CB3823Cc07"
}
```

- `type` must be `WALLET-CREATE`
- `from` is the owner address
- `to` is the factory address (Polygon mainnet)
- No user signature needed

**Factory address (Polygon 137):** `0x00000000000Fb5C9ADea0298D729A0CB3823Cc07`
**Beacon address:** `0x7A18EDfe055488A3128f01F563e5B479D92ffc3a`

**Polling:** Poll until `STATE_CONFIRMED` before treating the wallet as ready.

### Deterministic Address Derivation

```
walletId = bytes32(owner)
args     = abi.encode(factory, walletId)
salt     = keccak256(args)
```

1. Compute `uupsWallet`
2. `eth_call` factory with `0x49493a4d` (`BEACON()`) — if revert or zero, return `uupsWallet`
3. If non-zero beacon: check `eth_getCode(uupsWallet)` — if code exists, return `uupsWallet`
4. Otherwise compute and return `beaconWallet`

---

## 3. Submit a Deposit Wallet Batch (`WALLET`)

### Step 1: Fetch Nonce

```
GET /nonce?address=0xOwnerAddress&type=WALLET
```

### Step 2: Sign the Batch (EIP-712)

**Domain:**
```typescript
{ name: "DepositWallet", version: "1", chainId, verifyingContract: depositWalletAddress }
```

**Types:**
```typescript
const types = {
  Call: [
    { name: "target", type: "address" },
    { name: "value", type: "uint256" },
    { name: "data", type: "bytes" },
  ],
  Batch: [
    { name: "wallet", type: "address" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "calls", type: "Call[]" },
  ],
};
```

The signature is a normal 65-byte EIP-712 signature with `0x` prefix.

### Step 3: Submit

**Endpoint:** `POST /submit`

```json
{
  "type": "WALLET",
  "from": "0xOwnerAddress",
  "to": "0x00000000000Fb5C9ADea0298D729A0CB3823Cc07",
  "nonce": "0",
  "signature": "0x65ByteBatchSignature",
  "depositWalletParams": {
    "depositWallet": "0xDepositWallet",
    "deadline": "1760000000",
    "calls": [
      { "target": "0xTokenOrContract", "value": "0", "data": "0xCalldata" }
    ]
  }
}
```

Poll until `STATE_CONFIRMED`.

---

## 4. CLOB: Sync Balance and Allowance

After funding or approving, update the CLOB cache:

**Collateral:**
```
GET /balance-allowance/update?asset_type=COLLATERAL&signature_type=3
```

**Conditional:**
```
GET /balance-allowance/update?asset_type=CONDITIONAL&token_id=TOKEN_ID&signature_type=3
```

**Auth:** Standard CLOB L2 headers.

---

## 5. CLOB: Place Orders (`POLY_1271` / `signatureType = 3`)

**Endpoint:** `POST /order`

```json
{
  "order": {
    "maker": "0xDepositWallet",
    "signer": "0xDepositWallet",
    "signatureType": 3,
    "signature": "0xWrapped1271Signature",
    ...
  },
  "owner": "CLOB_API_KEY",
  "orderType": "GTC"
}
```

### Critical Rules
- `maker` and `signer` must be the deposit wallet address
- `signatureType` must be `3`
- `signature` is an **ERC-7739-wrapped** signature, not raw EIP-712
- `POLY_1271` is supported on V2 orders only

### ERC-7739 Wrapping

The owner signs a nested `TypedDataSign` payload where the deposit wallet domain is:
- `name`: `DepositWallet`, `version`: `1`, `chainId`: current, `verifyingContract`: deposit wallet address
- `salt`: `0x0000000000000000000000000000000000000000000000000000000000000000`

The order is signed against the correct CTF Exchange V2 verifying contract for the market.

---

## 6. SDK Examples

### TypeScript

```typescript
// Deploy wallet
const depositWalletAddress = await relayer.deriveDepositWalletAddress();
const response = await relayer.deployDepositWallet();
const confirmed = await response.wait();

// Execute batch
const calls: DepositWalletCall[] = [{
  target: process.env.PUSD_ADDRESS!,
  value: "0",
  data: approveCalldata,
}];
const deadline = Math.floor(Date.now() / 1000 + 600).toString();
const response = await relayer.executeDepositWalletBatch(
  calls, depositWalletAddress, deadline,
);

// Trade
const clob = new ClobClient({
  host: process.env.CLOB_API_URL!,
  chain: chainId,
  signer: walletClient,
  creds,
  signatureType: SignatureTypeV2.POLY_1271,
  funderAddress: depositWalletAddress,
});
```

**Required packages:** `@polymarket/builder-relayer-client`, `@polymarket/clob-client-v2`, `@polymarket/builder-signing-sdk`, `viem`

### Python

```python
# Deploy
deposit_wallet = relayer.get_expected_deposit_wallet()
response = relayer.deploy_deposit_wallet()
confirmed = response.wait()

# Execute batch
nonce_payload = relayer.get_nonce(relayer.signer.address(), TransactionType.WALLET.value)
wallet_nonce = str(nonce_payload["nonce"])
call = DepositWalletCall(target=os.environ["PUSD_ADDRESS"], value="0", data=approve_calldata)
response = relayer.execute_deposit_wallet_batch(
    calls=[call], wallet_address=deposit_wallet,
    nonce=wallet_nonce, deadline=str(int(time.time()) + 600),
)

# Trade
clob = ClobClient(
    host=os.environ["CLOB_API_URL"], chain_id=..., key=...,
    creds=creds, signature_type=SignatureTypeV2.POLY_1271,
    funder=deposit_wallet,
)
```

**Required packages:** `py-builder-relayer-client`, `py-builder-signing-sdk`, `py-clob-client-v2`

---

## 7. Common Issues

| Problem | Fix |
|---------|-----|
| Order rejected — invalid signature | Check `signatureType=3`, maker/signer=wallet, ERC-7739 wrapping |
| Wallet batch rejected | Fetch fresh nonce, future deadline, 65-byte EIP-712 sig |
| "Not enough balance" | pUSD must be in deposit wallet, not EOA; update CLOB cache |
| Allowance missing | Approvals from deposit wallet via relayer `WALLET` batch |
| Auth confusion | Relayer and CLOB auth are independent |