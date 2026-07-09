---
name: polymarket-geoblock-rate-limits
description: Polymarket geographic restrictions and API rate limits reference
version: 1.0.0
source: https://docs.polymarket.com/api-reference/
---

# Polymarket Geoblock & Rate Limits

---

## Geographic Restrictions

**Endpoint:** `GET https://polymarket.com/api/geoblock`

```json
{ "blocked": true, "ip": "203.0.113.42", "country": "US", "region": "NY" }
```

### Blocked Completely (OFAC Sanctioned)

IR, SY, CU, KP, UA-43, UA-14, UA-09 — no new orders, cannot close positions.

### Close-Only (Frontend + API)

AU, BY, BE, BI, BR, CA-BC/ON/AB/QC, CF, CD, ET, FR, DE, IQ, IT, LB, LY, MM, NI, PL, RU, SG, SO, SK, SS, SD, TW, TH, GB, US, UM, VE, YE, ZW — can close positions but not open new ones.

### Close-Only (Frontend Only)

JP, NL, MT (sports only) — API is unrestricted.

### Server Infrastructure

- Primary: `eu-west-2`
- Closest non-georestricted: `eu-west-1`
- Direct co-location via KYC/KYB form

---

## Rate Limits

All limits enforced via Cloudflare. Exceeded requests are throttled (delayed/queued), not immediately rejected. Limits reset on sliding windows.

### General

| Endpoint | Limit |
|----------|-------|
| General rate limiting | 15,000 req / 10s |
| Health check | 100 req / 10s |

### Gamma API

| Endpoint | Limit |
|----------|-------|
| General | 4,000 req / 10s |
| `/events` | 500 req / 10s |
| `/markets` | 300 req / 10s |
| `/markets` + `/events` (combined) | 900 req / 10s |
| `/comments` | 200 req / 10s |
| `/tags` | 200 req / 10s |
| `/public-search` | 350 req / 10s |

### Data API

| Endpoint | Limit |
|----------|-------|
| General | 1,000 req / 10s |
| `/trades` | 200 req / 10s |
| `/positions` | 150 req / 10s |
| `/closed-positions` | 150 req / 10s |

### CLOB API — Market Data

| Endpoint | Limit |
|----------|-------|
| `/book` | 1,500 req / 10s |
| `/books` | 500 req / 10s |
| `/price` | 1,500 req / 10s |
| `/prices` | 500 req / 10s |
| `/midpoint` | 1,500 req / 10s |
| `/midpoints` | 500 req / 10s |
| `/prices-history` | 1,000 req / 10s |
| Tick size | 200 req / 10s |

### CLOB API — Trading (Burst / Sustained)

| Endpoint | Burst | Sustained |
|----------|-------|-----------|
| `POST /order` | 5,000/10s | 120,000/10min |
| `DELETE /order` | 5,000/10s | 120,000/10min |
| `POST /orders` | 2,000/10s | 21,000/10min |
| `DELETE /orders` | 2,000/10s | 15,000/10min |
| `DELETE /cancel-all` | 250/10s | 6,000/10min |
| `DELETE /cancel-market-orders` | 1,500/10s | 21,000/10min |

### CLOB API — Ledger

| Endpoint | Limit |
|----------|-------|
| `/data/orders` | 500 req / 10s |
| `/data/trades` | 500 req / 10s |
| `/notifications` | 125 req / 10s |
| Balance allowance (GET) | 200 req / 10s |
| Balance allowance (UPDATE) | 50 req / 10s |
| API key endpoints | 100 req / 10s |

### Other

| Endpoint | Limit |
|----------|-------|
| Bridge API | 50 req / 10s |
| Relayer `/submit` | 25 req / 1min |
| User PNL API | 200 req / 10s |