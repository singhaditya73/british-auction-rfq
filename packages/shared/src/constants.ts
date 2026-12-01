export const SERVICE_TYPES = ["FTL", "PTL", "AIR", "RAIL"] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  FTL: "Full truckload",
  PTL: "Part truckload",
  AIR: "Air freight",
  RAIL: "Rail freight",
};

export const AUCTION_STATUSES = [
  "SCHEDULED",
  "ACTIVE",
  "CLOSED",
  "FORCE_CLOSED",
] as const;
export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

export const AUCTION_STATUS_LABELS: Record<AuctionStatus, string> = {
  SCHEDULED: "Scheduled",
  ACTIVE: "Live",
  CLOSED: "Closed",
  FORCE_CLOSED: "Force-closed",
};

export const TRIGGER_TYPES = [
  "BID_RECEIVED",
  "ANY_RANK_CHANGE",
  "L1_RANK_CHANGE",
] as const;
export type TriggerType = (typeof TRIGGER_TYPES)[number];

export const TRIGGER_LABELS: Record<TriggerType, string> = {
  BID_RECEIVED: "Bid received",
  ANY_RANK_CHANGE: "Any rank change",
  L1_RANK_CHANGE: "L1 rank change",
};
