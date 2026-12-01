import { describe, expect, it } from "vitest";
import { createRfqSchema, placeBidSchema } from "@gavel/shared";

const validRfq = {
  name: "Mumbai to Delhi Q3",
  reference: "RFQ-TEST-001",
  origin: "Mumbai",
  destination: "Delhi",
  serviceType: "FTL" as const,
  pickupDate: "2026-09-10",
  bidStartAt: "2026-09-01T10:00:00.000Z",
  bidCloseAt: "2026-09-01T12:00:00.000Z",
  forcedCloseAt: "2026-09-01T13:00:00.000Z",
  triggerWindowMinutes: 10,
  extensionMinutes: 5,
  triggerOnBid: true,
  triggerOnAnyRankChange: true,
  triggerOnL1Change: true,
};

describe("createRfqSchema", () => {
  it("accepts a valid British auction", () => {
    expect(createRfqSchema.safeParse(validRfq).success).toBe(true);
  });

  it("rejects a forced close that is not later than close", () => {
    const result = createRfqSchema.safeParse({
      ...validRfq,
      forcedCloseAt: validRfq.bidCloseAt,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["forcedCloseAt"]);
    }
  });

  it("rejects a close before the start", () => {
    const result = createRfqSchema.safeParse({
      ...validRfq,
      bidCloseAt: "2026-09-01T09:00:00.000Z",
    });
    expect(result.success).toBe(false);
  });

  it("requires at least one extension trigger", () => {
    const result = createRfqSchema.safeParse({
      ...validRfq,
      triggerOnBid: false,
      triggerOnAnyRankChange: false,
      triggerOnL1Change: false,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a malformed reference", () => {
    const result = createRfqSchema.safeParse({
      ...validRfq,
      reference: "bad reference!",
    });
    expect(result.success).toBe(false);
  });
});

describe("placeBidSchema", () => {
  const validBid = {
    supplierId: "11111111-1111-4111-8111-111111111111",
    freightCharges: 1000,
    originCharges: 100,
    destinationCharges: 50,
    transitDays: 2,
    validityDays: 14,
  };

  it("accepts a valid quote", () => {
    expect(placeBidSchema.safeParse(validBid).success).toBe(true);
  });

  it("rejects a zero-value quote", () => {
    const result = placeBidSchema.safeParse({
      ...validBid,
      freightCharges: 0,
      originCharges: 0,
      destinationCharges: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative charges", () => {
    const result = placeBidSchema.safeParse({
      ...validBid,
      originCharges: -1,
    });
    expect(result.success).toBe(false);
  });

  it("rejects fractional transit days", () => {
    const result = placeBidSchema.safeParse({
      ...validBid,
      transitDays: 2.5,
    });
    expect(result.success).toBe(false);
  });
});
