---
name: polymarket-gamma-api
description: Complete Polymarket Gamma API reference — events, markets, tags, series, sports, search, profiles, comments
version: 1.0.0
source: https://docs.polymarket.com/api-spec/gamma-openapi.yaml
---

# Polymarket Gamma API

**Base URL:** `https://gamma-api.polymarket.com`

Fully public — no authentication required. The primary API for discovering and browsing market data.

---

## Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/status` | Health check — returns `"OK"` |

---

## Events

| Method | Path | Description |
|--------|------|-------------|
| GET | `/events` | List events (offset pagination) |
| GET | `/events/keyset` | List events (cursor pagination, recommended) |
| GET | `/events/{id}` | Get event by ID |
| GET | `/events/slug/{slug}` | Get event by slug |
| GET | `/events/{id}/tags` | Get event tags |
| GET | `/events/results` | List sport event results (x-excluded) |

### Event Query Parameters

`active`, `closed`, `archived`, `featured`, `cyom`, `tag_id`, `exclude_tag_id`, `tag_slug`, `related_tags`, `slug`, `id`, `volume_min`, `volume_max`, `liquidity_min`, `liquidity_max`, `start_date_min`, `start_date_max`, `end_date_min`, `end_date_max`, `series_id`, `game_id`, `tag_match`, `locale`, `include_chat`, `include_template`, `include_best_lines`, `title_search`, `live`, `event_date`, `event_week`, `recurrence`, `created_by`, `parent_event_id`, `include_children`, `partner_slug`, `featured_order`.

### Keyset Pagination Parameters

`limit` (1–500, default 20), `after_cursor` (string), `order` (comma-separated), `ascending`. `offset` returns 422.

### Keyset Response

```json
{
  "events": [Event, ...],
  "next_cursor": "opaque-cursor-string"
}
```

Always includes Series, Tags, Markets, and EventCreators relations.

---

## Markets

| Method | Path | Description |
|--------|------|-------------|
| GET | `/markets` | List markets (offset pagination) |
| GET | `/markets/keyset` | List markets (cursor pagination, max 100 results) |
| GET | `/markets/{id}` | Get market by ID |
| GET | `/markets/slug/{slug}` | Get market by slug |
| GET | `/markets/{id}/tags` | Get market tags |

### Market Query Parameters

`id`, `slug`, `clob_token_ids`, `condition_ids`, `question_ids`, `market_maker_address`, `tag_id`, `exclude_tag_id`, `related_tags`, `tag_match`, `cyom`, `closed` (default false), `active`, `uma_resolution_status`, `game_id`, `sports_market_types`, `rewards_min_size`, `rfq_enabled`, `liquidity_num_min/max`, `volume_num_min/max`, `start_date_min/max`, `end_date_min/max`, `locale`, `include_tag`.

### Market Fields (100+)

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Market ID |
| `question` | string | Market question text |
| `conditionId` | string | CTF condition ID |
| `slug` | string | URL-friendly slug |
| `clobTokenIds` | string | CLOB token IDs (JSON array) |
| `outcomes` | string | JSON array `["Yes", "No"]` |
| `outcomePrices` | string | JSON array `["0.20", "0.80"]` |
| `enableOrderBook` | boolean | Whether CLOB trading is enabled |
| `active` | boolean | Market is active |
| `closed` | boolean | Market is closed |
| `archived` | boolean | Market is archived |
| `acceptingOrders` | boolean | Currently accepting orders |
| `negRisk` | boolean | Neg risk market |
| `minimumTickSize` | number | Min price increment |
| `minimumOrderSize` | number | Min order size |
| `makerBaseFee` | integer | Maker fee in bps |
| `takerBaseFee` | integer | Taker fee in bps |
| `volumeNum` | number | Total volume |
| `liquidityNum` | number | Total liquidity |
| `volume24hr` | number | 24h volume |
| `endDateIso` | string | End date ISO 8601 |
| `gameStartTime` | string | Game start time |
| `secondsDelay` | integer | Taker delay in seconds |
| `oneDayPriceChange` | number | 24h price change |
| `lastTradePrice` | number | Last trade price |
| `bestBid` | number | Best bid price |
| `bestAsk` | number | Best ask price |
| `spread` | number | Current spread |
| `rewardsMinSize` | number | Min size for rewards |
| `rewardsMaxSpread` | number | Max spread for rewards |
| `competitive` | number | Competitive score |
| `feesEnabled` | boolean | Fees enabled on market |
| `feeSchedule` | object | `{rate, exponent, takerOnly, rebateRate}` |
| `rfqEnabled` | boolean | RFQ enabled |
| `image` | string | Market image URL |
| `icon` | string | Market icon URL |
| `tags` | array | Associated tags |
| `events` | array | Parent events |
| `sportsMarketType` | string | Sports market type |

---

## Tags

| Method | Path | Description |
|--------|------|-------------|
| GET | `/tags` | List tags |
| GET | `/tags/{id}` | Get tag by ID |
| GET | `/tags/slug/{slug}` | Get tag by slug |
| GET | `/tags/{id}/related-tags` | Related tags by tag ID |
| GET | `/tags/slug/{slug}/related-tags` | Related tags by tag slug |
| GET | `/tags/{id}/related-tags/tags` | Get tags related to tag ID |
| GET | `/tags/slug/{slug}/related-tags/tags` | Get tags related to tag slug |

Tag fields: `id`, `label`, `slug`, `forceShow`, `forceHide`, `isCarousel`, `publishedAt`.

Related tags params: `omit_empty` (boolean), `status` (`active`/`closed`/`all`).

---

## Series

| Method | Path | Description |
|--------|------|-------------|
| GET | `/series` | List series |
| GET | `/series/{id}` | Get series by ID |

Series fields: `id`, `title`, `slug`, `subtitle`, `seriesType`, `recurrence`, `description`, `image`, `icon`, `layout`, `active`, `closed`, `featured`, `volume`, `liquidity`, `volume24hr`, `startDate`, `pythTokenID`, `cgAssetName`, `events[]`, `tags[]`, `categories[]`, `collections[]`.

---

## Sports

| Method | Path | Description |
|--------|------|-------------|
| GET | `/sports` | Get sports metadata |
| GET | `/sports/market-types` | Get valid sports market types |
| GET | `/teams` | List teams (filterable by `league`, `name`, `abbreviation`) |
| GET | `/teams/{id}` | Get team by ID |

Sports metadata: `sport` (identifier), `image` (URL), `resolution` (URL), `ordering` (`home`/`away`), `tags` (comma-separated tag IDs), `series` (identifier).

---

## Search

| Method | Path | Parameters |
|--------|------|------------|
| GET | `/public-search` | `q` (required), `events_status`, `events_tag`, `limit_per_type`, `page`, `sort`, `search_tags`, `search_profiles`, `recurrence`, `exclude_tag_id`, `optimized` |

Returns: `{ events: Event[], tags: SearchTag[], profiles: Profile[], pagination: { hasMore, totalResults } }`

---

## Profiles

| Method | Path | Description |
|--------|------|-------------|
| GET | `/public-profile` | Get public profile by wallet address (`?address=0x...`) |

Profile fields: `name`, `pseudonym`, `bio`, `proxyWallet`, `profileImage`, `displayUsernamePublic`, `xUsername`, `verifiedBadge`, `users` (creator/mod flags), `createdAt`.

---

## Comments

| Method | Path | Description |
|--------|------|-------------|
| GET | `/comments` | List comments (filter by `parent_entity_type`, `parent_entity_id`, `holders_only`) |
| GET | `/comments/{id}` | Get comments by comment ID |
| GET | `/comments/user_address/{user_address}` | Get comments by user address |

Comment fields: `id`, `body`, `parentEntityType`, `parentEntityID`, `parentCommentID`, `userAddress`, `replyAddress`, `createdAt`, `profile` (name, pseudonym, proxyWallet, etc.), `reactions[]`, `reactionCount`, `reportCount`.

---

## Pagination

All list endpoints support `limit` and `offset`. Keyset endpoints use `after_cursor` — `offset` returns 422.

- **Keyset events:** `limit` 1–500 (default 20)
- **Keyset markets:** `limit` 1–100 (default 20)
- **Offset pagination:** `limit` + `offset` on non-keyset endpoints

### Fetching Strategies

1. **By slug** — Direct lookup: `GET /events?slug={slug}` or `GET /events/slug/{slug}`
2. **By tag** — Category browsing: `GET /events?tag_id={id}&active=true&closed=false`
3. **All active** — Discovery: `GET /events?active=true&closed=false&limit=100`
4. **Sort by volume** — `?order=volume_24hr&ascending=false`

Best practice: prefer events endpoint (events contain markets), use `active=true` (closed defaults to false).

---

## Event Fields

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Event ID |
| `title` | string | Event title |
| `subtitle` | string | Event subtitle |
| `slug` | string | URL slug |
| `description` | string | Event description |
| `active` | boolean | Active status |
| `closed` | boolean | Closed status |
| `featured` | boolean | Featured event |
| `volume` | number | Total volume |
| `volume24hr` | number | 24h volume |
| `liquidity` | number | Total liquidity |
| `openInterest` | number | Open interest |
| `negRisk` | boolean | Negative risk event |
| `enableOrderBook` | boolean | CLOB enabled |
| `startDate` | date-time | Event start |
| `endDate` | date-time | Event end |
| `closedTime` | date-time | When event closed |
| `markets[]` | array | Associated markets |
| `series[]` | array | Associated series |
| `tags[]` | array | Associated tags |
| `categories[]` | array | Categories |
| `image` | string | Image URL |
| `icon` | string | Icon URL |
| `competitive` | number | Competitive score |
| `commentCount` | integer | Comment count |
| `cyom` | boolean | Create your own market |
| `live` | boolean | Live (sports) |
| `gameStatus` | string | Sports game status |
| `eventDate` | string | Sports event date |
| `startTime` | date-time | Sports start time |
| `eventWeek` | integer | Sports event week |