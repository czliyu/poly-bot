/**
 * @file API type definitions for Polymarket
 */

import type { Side } from "@polymarket/clob-client";

export * from "./strategy";

// === Gamma API Types ===

export interface GammaEvent {
  id: string;
  title: string;
  subtitle: string;
  slug: string;
  description: string;
  active: boolean;
  closed: boolean;
  featured: boolean;
  volume: number;
  volume24hr: number;
  liquidity: number;
  openInterest: number;
  negRisk: boolean;
  startDate: string;
  endDate: string;
  closedTime: string | null;
  markets: GammaMarket[];
  series: GammaSeries[];
  tags: GammaTag[];
  categories: GammaTag[];
  image?: string;
  icon?: string;
  competitive: number;
  commentCount: number;
  cyom: boolean;
  live: boolean;
  gameStatus?: string;
  eventDate?: string;
}

export interface GammaMarket {
  id: string;
  question: string;
  conditionId: string;
  slug: string;
  clobTokenIds: string;
  outcomes: string;
  outcomePrices: string;
  enableOrderBook: boolean;
  active: boolean;
  closed: boolean;
  archived: boolean;
  acceptingOrders: boolean;
  negRisk: boolean;
  minimumTickSize: number;
  minimumOrderSize: number;
  makerBaseFee: number;
  takerBaseFee: number;
  volumeNum: number;
  liquidityNum: number;
  volume24hr: number;
  endDateIso: string;
  gameStartTime?: string;
  secondsDelay: number;
  oneDayPriceChange: number;
  lastTradePrice: number;
  bestBid: number;
  bestAsk: number;
  spread: number;
  rewardsMinSize: number;
  rewardsMaxSpread: number;
  competitive: number;
  feesEnabled: boolean;
  rfqEnabled: boolean;
  image?: string;
  icon?: string;
  tags: GammaTag[];
  events: GammaEvent[];
  sportsMarketType?: string;
}

export interface GammaTag {
  id: string;
  label: string;
  slug: string;
  forceShow?: boolean;
  forceHide?: boolean;
  isCarousel?: boolean;
  publishedAt?: string;
}

export interface GammaSeries {
  id: string;
  title: string;
  slug: string;
  subtitle?: string;
  seriesType?: string;
  recurrence?: string;
  description?: string;
  image?: string;
  icon?: string;
  layout?: string;
  active: boolean;
  closed: boolean;
  featured: boolean;
  volume: number;
  liquidity: number;
  volume24hr: number;
  startDate?: string;
}

// === CLOB API Types ===

export interface OrderBookEntry {
  price: number;
  size: number;
}

export interface OrderBook {
  market: string;
  assetId: string;
  timestamp: string;
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
  minOrderSize: string;
  tickSize: string;
  negRisk: boolean;
  lastTradePrice: string;
}

export interface CLOBOrder {
  orderId: string;
  status: "live" | "matched" | "delayed" | "unmatched" | "canceled";
  owner: string;
  makerAddress: string;
  market: string;
  assetId: string;
  side: Side;
  originalSize: number;
  sizeMatched: number;
  price: number;
  outcome: string;
  expiration: number;
  orderType: "GTC" | "GTD" | "FOK" | "FAK";
  associateTrades: unknown[];
  createdAt: string;
}

export interface PostOrderResponse {
  success: boolean;
  orderID: string;
  status: "live" | "matched" | "delayed" | "unmatched";
  makingAmount: string;
  takingAmount: string;
  errorMsg: string;
  transactionsHashes: string[];
  tradeIDs: string[];
}

// === Data API Types ===

export interface UserPosition {
  proxyWallet: string;
  asset: string;
  conditionId: string;
  size: number;
  avgPrice: number;
  initialValue: number;
  currentValue: number;
  cashPnl: number;
  percentPnl: number;
  totalBought: number;
  realizedPnl: number;
  percentRealizedPnl: number;
  curPrice: number;
  redeemable: boolean;
  mergeable: boolean;
  title: string;
  slug: string;
  icon?: string;
  eventSlug: string;
  outcome: string;
  outcomeIndex: number;
  oppositeOutcome: string;
  oppositeAsset: string;
  endDate?: string;
  negativeRisk: boolean;
}

export interface TradeHistory {
  proxyWallet: string;
  side: Side;
  asset: string;
  conditionId: string;
  size: number;
  price: number;
  timestamp: number;
  title: string;
  slug: string;
  outcome: string;
  outcomeIndex: number;
  transactionHash?: string;
}

export interface LeaderboardEntry {
  rank: number;
  proxyWallet: string;
  userName: string;
  vol: number;
  pnl: number;
  profileImage?: string;
  xUsername?: string;
  verifiedBadge?: boolean;
}

// === WebSocket Types ===

export interface WsPriceUpdate {
  tokenId: string;
  bestBid: number;
  bestAsk: number;
  lastTradePrice: number;
  timestamp: number;
}

export interface WsMarketResolved {
  conditionId: string;
  outcomeIndex: number;
  timestamp: number;
}

export type WsEventType =
  | "book"
  | "price_change"
  | "tick_size_change"
  | "last_trade_price"
  | "best_bid_ask"
  | "new_market"
  | "market_resolved"
  | "trade"
  | "order";

export interface WsMessage<T = unknown> {
  type: WsEventType;
  payload: T;
  timestamp: number;
}
