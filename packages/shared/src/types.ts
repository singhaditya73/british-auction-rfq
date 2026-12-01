import type {
  AuctionStatus,
  ServiceType,
  TriggerType,
} from "./constants";

export interface Supplier {
  id: string;
  name: string;
  code: string;
}

export interface AuctionConfig {
  triggerWindowMinutes: number;
  extensionMinutes: number;
  triggerOnBid: boolean;
  triggerOnAnyRankChange: boolean;
  triggerOnL1Change: boolean;
}

export interface LowestBid {
  totalCharges: number;
  supplierName: string;
}

export interface RfqSummary {
  id: string;
  reference: string;
  name: string;
  origin: string;
  destination: string;
  serviceType: ServiceType;
  pickupDate: string;
  currency: string;
  bidStartAt: string;
  bidCloseAt: string;
  forcedCloseAt: string;
  triggerWindowOpensAt: string;
  status: AuctionStatus;
  config: AuctionConfig;
  lowestBid: LowestBid | null;
  bidCount: number;
  supplierCount: number;
  extensionCount: number;
  createdAt: string;
}

export interface BidDto {
  id: string;
  rfqId: string;
  supplier: Supplier;
  freightCharges: number;
  originCharges: number;
  destinationCharges: number;
  totalCharges: number;
  transitDays: number;
  validityDays: number;
  notes: string | null;
  submittedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  supplier: Supplier;
  totalCharges: number;
  freightCharges: number;
  originCharges: number;
  destinationCharges: number;
  transitDays: number;
  validityDays: number;
  placedAt: string;
  bidCount: number;
  isLeader: boolean;
}

export interface AuctionExtensionDto {
  id: string;
  fromCloseAt: string;
  toCloseAt: string;
  triggerTypes: TriggerType[];
  extensionMinutes: number;
  bidId: string | null;
  createdAt: string;
}

export const ACTIVITY_TYPES = [
  "RFQ_CREATED",
  "BID_PLACED",
  "AUCTION_EXTENDED",
  "EXTENSION_BLOCKED",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface ActivityDto {
  id: string;
  type: ActivityType;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface RfqDetail extends RfqSummary {
  bids: BidDto[];
  leaderboard: LeaderboardEntry[];
  extensions: AuctionExtensionDto[];
  activity: ActivityDto[];
  serverTime: string;
  canBid: boolean;
  bidBlockedReason: string | null;
  isInTriggerWindow: boolean;
}

export interface AuctionListStats {
  liveCount: number;
  scheduledCount: number;
  quotesOnLiveAuctions: number;
  totalExtensions: number;
  closingWithinHour: number;
}

export interface AuctionListMeta {
  counts: Record<AuctionStatus, number>;
  stats: AuctionListStats;
}

export interface AuctionListResponse {
  data: RfqSummary[];
  meta: AuctionListMeta;
}

export interface ExtensionOutcome {
  extended: boolean;
  reasons: TriggerType[];
  fromCloseAt: string;
  toCloseAt: string;
  cappedByForcedClose: boolean;
}

export interface PlaceBidResult {
  bid: BidDto;
  supplierRank: number;
  extension: ExtensionOutcome;
  serverTime: string;
}

export interface HealthResponse {
  status: "ok";
  database: "up";
  time: string;
}
