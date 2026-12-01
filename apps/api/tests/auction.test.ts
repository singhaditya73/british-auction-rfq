import { describe, expect, it } from "vitest";
import type { AuctionConfig } from "@gavel/shared";
import {
  deriveStatus,
  evaluateExtension,
  isInTriggerWindow,
  rankSuppliers,
  rankingOrder,
  type RankingBid,
} from "../src/domain/auction";

const base = new Date("2026-09-01T12:00:00.000Z");
const min = (minutes: number) => new Date(base.getTime() + minutes * 60_000);

const config: AuctionConfig = {
  triggerWindowMinutes: 10,
  extensionMinutes: 5,
  triggerOnBid: true,
  triggerOnAnyRankChange: true,
  triggerOnL1Change: true,
};

function bid(
  id: string,
  supplierId: string,
  totalCharges: number,
  submittedAt: Date,
): RankingBid {
  return { id, supplierId, totalCharges, submittedAt };
}

describe("deriveStatus", () => {
  const timing = {
    bidStartAt: min(0),
    bidCloseAt: min(60),
    forcedCloseAt: min(120),
  };

  it("is scheduled before the start", () => {
    expect(deriveStatus(timing, min(-1))).toBe("SCHEDULED");
  });

  it("is active from start inclusive until close", () => {
    expect(deriveStatus(timing, min(0))).toBe("ACTIVE");
    expect(deriveStatus(timing, min(59))).toBe("ACTIVE");
  });

  it("is closed when the close time passes before forced close", () => {
    expect(deriveStatus(timing, min(60))).toBe("CLOSED");
    expect(deriveStatus(timing, min(200))).toBe("CLOSED");
  });

  it("is force-closed when close was pushed to the forced close", () => {
    expect(
      deriveStatus(
        {
          bidStartAt: min(0),
          bidCloseAt: min(120),
          forcedCloseAt: min(120),
        },
        min(120),
      ),
    ).toBe("FORCE_CLOSED");
  });

  it("stays active if now is before a close that equals forced close", () => {
    expect(
      deriveStatus(
        {
          bidStartAt: min(0),
          bidCloseAt: min(120),
          forcedCloseAt: min(120),
        },
        min(30),
      ),
    ).toBe("ACTIVE");
  });
});

describe("rankSuppliers", () => {
  it("ranks suppliers by their best quote", () => {
    const rankings = rankSuppliers([
      bid("a1", "a", 100, min(1)),
      bid("a2", "a", 90, min(2)),
      bid("b1", "b", 95, min(3)),
      bid("c1", "c", 110, min(4)),
    ]);

    expect(rankings.map((entry) => entry.supplierId)).toEqual(["a", "b", "c"]);
    expect(rankings[0]).toMatchObject({
      rank: 1,
      totalCharges: 90,
      bestBidId: "a2",
      bidCount: 2,
    });
  });

  it("breaks equal-price ties in favour of the earlier submission", () => {
    const rankings = rankSuppliers([
      bid("b1", "b", 90, min(2)),
      bid("a1", "a", 90, min(1)),
    ]);
    expect(rankings.map((entry) => entry.supplierId)).toEqual(["a", "b"]);
  });

  it("uses the bid id as a deterministic last tie-break", () => {
    const rankings = rankSuppliers([
      bid("b", "b", 90, min(1)),
      bid("a", "a", 90, min(1)),
    ]);
    expect(rankings.map((entry) => entry.supplierId)).toEqual(["a", "b"]);
  });
});

describe("isInTriggerWindow", () => {
  it("opens exactly X minutes before close and excludes close itself", () => {
    expect(isInTriggerWindow(min(50), min(60), 10)).toBe(true);
    expect(isInTriggerWindow(min(49.9), min(60), 10)).toBe(false);
    expect(isInTriggerWindow(min(60), min(60), 10)).toBe(false);
  });
});

describe("evaluateExtension", () => {
  const previousOrder = ["a", "b", "c"];

  it("does nothing when the bid lands before the trigger window", () => {
    const decision = evaluateExtension({
      now: min(45),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config,
      previousOrder,
      nextOrder: ["c", "a", "b"],
    });
    expect(decision.extended).toBe(false);
    expect(decision.reasons).toEqual([]);
  });

  it("extends when a bid is received inside the window", () => {
    const decision = evaluateExtension({
      now: min(55),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config,
      previousOrder,
      nextOrder: previousOrder,
    });
    expect(decision.extended).toBe(true);
    expect(decision.newCloseAt).toEqual(min(65));
    expect(decision.reasons).toEqual(["BID_RECEIVED"]);
  });

  it("adds every configured trigger that matched", () => {
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config,
      previousOrder,
      nextOrder: ["c", "a", "b"],
    });
    expect(decision.reasons).toEqual([
      "BID_RECEIVED",
      "ANY_RANK_CHANGE",
      "L1_RANK_CHANGE",
    ]);
  });

  it("extends on an L1 change when only that trigger is enabled", () => {
    const l1Only: AuctionConfig = {
      ...config,
      triggerOnBid: false,
      triggerOnAnyRankChange: false,
    };
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config: l1Only,
      previousOrder,
      nextOrder: ["c", "a", "b"],
    });
    expect(decision.extended).toBe(true);
    expect(decision.reasons).toEqual(["L1_RANK_CHANGE"]);
  });

  it("does not extend on an L1 change if only rank-change triggers are off", () => {
    const bidOnly: AuctionConfig = {
      ...config,
      triggerOnBid: false,
      triggerOnAnyRankChange: false,
      triggerOnL1Change: false,
    };
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config: bidOnly,
      previousOrder,
      nextOrder: ["a", "b", "c"],
    });
    expect(decision.extended).toBe(false);
    expect(decision.reasons).toEqual([]);
  });

  it("extends on any rank change even when L1 is unchanged", () => {
    const anyRank: AuctionConfig = {
      ...config,
      triggerOnBid: false,
      triggerOnL1Change: false,
    };
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config: anyRank,
      previousOrder,
      nextOrder: ["a", "c", "b"],
    });
    expect(decision.extended).toBe(true);
    expect(decision.reasons).toEqual(["ANY_RANK_CHANGE"]);
  });

  it("treats a new supplier entering the ranking as a rank change", () => {
    const anyRank: AuctionConfig = {
      ...config,
      triggerOnBid: false,
      triggerOnL1Change: false,
    };
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config: anyRank,
      previousOrder,
      nextOrder: ["a", "b", "c", "d"],
    });
    expect(decision.reasons).toEqual(["ANY_RANK_CHANGE"]);
  });

  it("never extends beyond the forced close", () => {
    const decision = evaluateExtension({
      now: min(117),
      bidCloseAt: min(120),
      forcedCloseAt: min(122),
      config,
      previousOrder,
      nextOrder: ["c", "a", "b"],
    });
    expect(decision.extended).toBe(true);
    expect(decision.newCloseAt).toEqual(min(122));
  });

  it("marks a matched trigger as capped when already at forced close", () => {
    const decision = evaluateExtension({
      now: min(118),
      bidCloseAt: min(120),
      forcedCloseAt: min(120),
      config,
      previousOrder,
      nextOrder: ["c", "a", "b"],
    });
    expect(decision.extended).toBe(false);
    expect(decision.cappedByForcedClose).toBe(true);
    expect(decision.newCloseAt).toEqual(min(120));
  });

  it("ignores rank changes when the bid trigger is the only enabled rule", () => {
    const bidOnly: AuctionConfig = {
      ...config,
      triggerOnAnyRankChange: false,
      triggerOnL1Change: false,
    };
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config: bidOnly,
      previousOrder,
      nextOrder: ["c", "a", "b"],
    });
    expect(decision.reasons).toEqual(["BID_RECEIVED"]);
  });

  it("returns the existing close when no trigger matches", () => {
    const decision = evaluateExtension({
      now: min(58),
      bidCloseAt: min(60),
      forcedCloseAt: min(120),
      config: {
        ...config,
        triggerOnBid: false,
        triggerOnL1Change: false,
      },
      previousOrder,
      nextOrder: ["a", "b", "c"],
    });
    expect(decision.extended).toBe(false);
    expect(decision.newCloseAt).toEqual(min(60));
    expect(decision.cappedByForcedClose).toBe(false);
  });
});

describe("rankingOrder", () => {
  it("returns suppliers in ranked order", () => {
    const rankings = rankSuppliers([
      bid("a1", "a", 90, min(1)),
      bid("b1", "b", 80, min(2)),
    ]);
    expect(rankingOrder(rankings)).toEqual(["b", "a"]);
  });
});
