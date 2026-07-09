---
name: polymarket-contracts
description: Polymarket contract addresses, error codes, and resources for Polygon mainnet
version: 1.0.0
source: https://docs.polymarket.com/resources/
---

# Polymarket Contracts & Resources

---

## Contract Addresses (Polygon Mainnet, Chain ID: 137)

### Core Trading

| Contract | Address |
|----------|---------|
| CTF Exchange V2 | `0xE111180000d2663C0091e4f400237545B87B996B` |
| Neg Risk CTF Exchange | `0xe2222d279d744050d28e00520010520000310F59` |
| Neg Risk Adapter | `0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296` |
| Conditional Tokens (CTF) | `0x4D97DCd97eC945f40cF65F87097ACe5EA0476045` |

### Combos

| Contract | Address |
|----------|---------|
| PositionManager (proxy) | `0x006F54F7f9A22e0000CC2AB60031000000ae9fEF` |
| PositionManager (impl) | `0x30c038F0Dae8dcC3E6AD51D016F50821D32Cb87e` |
| BinaryModule (proxy) | `0x1000008dD9001B968442c1000017eaE6E0dA00Ba` |
| BinaryModule (impl) | `0x492FEc596eC347459E1Ebe30b9245EB3B49B1BBa` |
| NegRiskModule (proxy) | `0x200000900045e3B6259600682756002200028933` |
| NegRiskModule (impl) | `0xA61e7ca374F721D5b9FD5b0FEe6Fb90f27d448d7` |
| CombinatorialModule (proxy) | `0x30000034706C7d8e12009DAB006Be20000c031A8` |
| CombinatorialModule (impl) | `0xb529b2430d78868422C47934d9d61cC9D0C53dBb` |
| Exchange (proxy) | `0xe3333700cA9d93003F00f0F71f8515005F6c00Aa` |
| Exchange (impl) | `0x7345C6842b244926125ed4054905cAc49620B5dc` |
| AutoRedeemer (proxy) | `0xa1200000d0002264C9a1698e001292D00E1b00af` |
| AutoRedeemer (impl) | `0x64860bFD14fCcaAc09cd36f347784a9616AfB66C` |

### Collateral

| Contract | Address |
|----------|---------|
| pUSD (proxy) | `0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB` |
| pUSD (impl) | `0x6bBCef9f7ef3B6C592c99e0f206a0DE94Ad0925f` |
| CollateralOnramp | `0x93070a847efEf7F70739046A929D47a521F5B8ee` |
| CollateralOfframp | `0x2957922Eb93258b93368531d39fAcCA3B4dC5854` |
| PermissionedRamp | `0xebC2459Ec962869ca4c0bd1E06368272732BCb08` |
| CtfCollateralAdapter | `0xAdA100Db00Ca00073811820692005400218FcE1f` |
| NegRiskCtfCollateralAdapter | `0xadA2005600Dec949baf300f4C6120000bDB6eAab` |

### Wallet Factories

| Contract | Address |
|----------|---------|
| Deposit Wallet Factory | `0x00000000000Fb5C9ADea0298D729A0CB3823Cc07` |
| Deposit Wallet Beacon | `0x7A18EDfe055488A3128f01F563e5B479D92ffc3a` |
| Gnosis Safe Factory | `0xaacfeea03eb1561c4e67d661e40682bd20e3541b` |
| Polymarket Proxy Factory | `0xaB45c5A4B0c941a2F231C04C3f49182e1A254052` |

### Resolution

| Contract | Address |
|----------|---------|
| UMA Adapter | `0x6A9D222616C90FcA5754cd1333cFD9b7fb6a4F74` |
| UMA Optimistic Oracle | `0xCB1822859cEF82Cd2Eb4E6276C7916e692995130` |

---

## CLOB API Error Codes

### Status Code Reference

| Code | Meaning | Common Causes |
|------|---------|---------------|
| 400 | Bad Request | Invalid params, malformed body, business logic violations |
| 401 | Unauthorized | Missing/invalid API key, bad HMAC, expired timestamp |
| 404 | Not Found | Market, order, or token ID doesn't exist |
| 425 | Too Early | Matching engine restarting — retry with backoff |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected — retry with backoff |
| 503 | Service Unavailable | Exchange paused, cancel-only, or post-only mode |

### Common Order Errors

| Error | Troubleshooting |
|-------|-----------------|
| `invalid post-only order: order crosses book` | Adjust price to rest on the book |
| `Price breaks minimum tick size rule` | Use `GET /tick-size` for valid increments |
| `Size lower than the minimum` | Order below market minimum |
| `Duplicated` | Order ID already submitted |
| `not enough balance / allowance` | Check via `GET /balance-allowance` |
| `invalid expiration` | Timestamp past or malformed |
| `FOK fully filled or killed` | Couldn't fully fill |
| `the market is not yet ready` | Market not open |

### Internal Override

The CLOB API remaps internal status codes: messages containing `"not found"` → 404, `"unauthorized"` → 401, `"context canceled"` → 400. Parse the error **message** for reliable classification.

---

## Server Infrastructure

- **Primary servers:** `eu-west-2`
- **Closest non-georestricted region:** `eu-west-1`
- Direct co-location available via KYC/KYB form

---

## Rate Limits

Rate limiting applies to all CLOB API endpoints. Exceeded requests return `429 Too Many Requests` — implement exponential backoff.

---

## Useful Links

- **Exchange source code:** `https://github.com/Polymarket/ctf-exchange`
- **TypeScript client:** `https://github.com/Polymarket/clob-client-v2`
- **Python client:** `https://github.com/Polymarket/py-clob-client-v2`
- **Rust client:** `https://github.com/Polymarket/polymarket-client-sdk-v2`
- **Relayer TS client:** `https://github.com/Polymarket/builder-relayer-client`
- **Relayer Python client:** `https://github.com/Polymarket/py-builder-relayer-client`
- **Code examples:** `https://github.com/Polymarket/examples`
- **Full docs index:** `https://docs.polymarket.com/llms.txt`