import type {
  AuctionStatus,
  AuctionConfig,
  TriggerType,
} from "@gavel/shared";

export interface RankingBid {
  id: string;
  supplierId: string;
  totalCharges: number;
  submittedAt: Date;
}

export interface SupplierRanking {
  rank: number;
  supplierId: string;
  bestBidId: string;
  totalCharges: number;
  submittedAt: Date;
  bidCount: number;
}

export interface AuctionTiming {
  bidStartAt: Date;
  bidCloseAt: Date;
  forcedCloseAt: Date;
}

function compareBids(a: RankingBid, b: RankingBid): number {
  if (a.totalCharges !== b.totalCharges) {
    return a.totalCharges - b.totalCharges;
  }
  const timeDelta = a.submittedAt.getTime() - b.submittedAt.getTime();
  if (timeDelta !== 0) return timeDelta;
  return a.id.localeCompare(b.id);
}

/**
 * A supplier is ranked on its best (lowest) quote. Ties are broken by who
 * submitted that price first, then by bid id so ordering is deterministic.
 */
export function rankSuppliers(bids: RankingBid[]): SupplierRanking[] {
  const bestBySupplier = new Map<string, RankingBid>();
  const countBySupplier = new Map<string, number>();

  for (const bid of bids) {
    countBySupplier.set(
      bid.supplierId,
      (countBySupplier.get(bid.supplierId) ?? 0) + 1,
    );
    const current = bestBySupplier.get(bid.supplierId);
    if (!current || compareBids(bid, current) < 0) {
      bestBySupplier.set(bid.supplierId, bid);
    }
  }

  return [...bestBySupplier.values()]
    .sort(compareBids)
    .map((bid, index) => ({
      rank: index + 1,
      supplierId: bid.supplierId,
      bestBidId: bid.id,
      totalCharges: bid.totalCharges,
      submittedAt: bid.submittedAt,
      bidCount: countBySupplier.get(bid.supplierId) ?? 1,
    }));
}

export function rankingOrder(rankings: SupplierRanking[]): string[] {
  return rankings.map((ranking) => ranking.supplierId);
}

export function deriveStatus(
  timing: Pick<AuctionTiming, "bidStartAt" | "bidCloseAt" | "forcedCloseAt">,
  now: Date,
): AuctionStatus {
  if (now < timing.bidStartAt) return "SCHEDULED";
  if (now < timing.bidCloseAt) return "ACTIVE";
  if (timing.bidCloseAt >= timing.forcedCloseAt) return "FORCE_CLOSED";
  return "CLOSED";
}

export function isInTriggerWindow(
  now: Date,
  bidCloseAt: Date,
  triggerWindowMinutes: number,
): boolean {
  const windowOpensAt =
    bidCloseAt.getTime() - triggerWindowMinutes * 60_000;
  return now.getTime() >= windowOpensAt && now.getTime() < bidCloseAt.getTime();
}

export interface ExtensionEvaluation {
  extended: boolean;
  newCloseAt: Date;
  reasons: TriggerType[];
  inTriggerWindow: boolean;
  cappedByForcedClose: boolean;
}

interface EvaluateExtensionInput {
  now: Date;
  bidCloseAt: Date;
  forcedCloseAt: Date;
  config: Pick<
    AuctionConfig,
    | "triggerWindowMinutes"
    | "extensionMinutes"
    | "triggerOnBid"
    | "triggerOnAnyRankChange"
    | "triggerOnL1Change"
  >;
  previousOrder: string[];
  nextOrder: string[];
}

/**
 * Called immediately after a bid has been accepted. An extension happens only
 * when the bid lands inside the trigger window AND at least one configured
 * trigger condition is met. The new close time is clamped at the forced close.
 */
export function evaluateExtension({
  now,
  bidCloseAt,
  forcedCloseAt,
  config,
  previousOrder,
  nextOrder,
}: EvaluateExtensionInput): ExtensionEvaluation {
  const inWindow = isInTriggerWindow(
    now,
    bidCloseAt,
    config.triggerWindowMinutes,
  );

  const anyRankChange =
    previousOrder.length !== nextOrder.length ||
    previousOrder.some((supplierId, index) => supplierId !== nextOrder[index]);
  const leaderChanged = previousOrder[0] !== nextOrder[0];

  const reasons: TriggerType[] = [];
  if (inWindow) {
    if (config.triggerOnBid) reasons.push("BID_RECEIVED");
    if (config.triggerOnAnyRankChange && anyRankChange) {
      reasons.push("ANY_RANK_CHANGE");
    }
    if (config.triggerOnL1Change && leaderChanged) {
      reasons.push("L1_RANK_CHANGE");
    }
  }

  if (reasons.length === 0) {
    return {
      extended: false,
      newCloseAt: bidCloseAt,
      reasons,
      inTriggerWindow: inWindow,
      cappedByForcedClose: false,
    };
  }

  const extendedClose = new Date(
    Math.min(
      bidCloseAt.getTime() + config.extensionMinutes * 60_000,
      forcedCloseAt.getTime(),
    ),
  );
  const extended = extendedClose.getTime() > bidCloseAt.getTime();

  return {
    extended,
    newCloseAt: extendedClose,
    reasons,
    inTriggerWindow: inWindow,
    cappedByForcedClose: !extended,
  };
}
