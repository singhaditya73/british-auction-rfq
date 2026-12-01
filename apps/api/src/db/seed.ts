import type {
  AuctionConfig,
  ServiceType,
  TriggerType,
} from "@gavel/shared";
import { withTransaction } from "./pool";
import { rankSuppliers, type RankingBid } from "../domain/auction";
import { describeTriggers } from "../services/format";

interface SeedBid {
  supplier: string;
  freight: number;
  origin: number;
  destination: number;
  transit: number;
  validity: number;
  atMin: number;
  notes?: string;
}

interface SeedExtension {
  fromMin: number;
  toMin: number;
  triggerTypes: TriggerType[];
  bidIndex: number;
}

interface SeedBlocked {
  atMin: number;
  bidIndex: number;
  triggerTypes: TriggerType[];
}

interface SeedAuction {
  reference: string;
  name: string;
  origin: string;
  destination: string;
  serviceType: ServiceType;
  pickupInDays: number;
  createdInMin: number;
  startInMin: number;
  closeInMin: number;
  forcedInMin: number;
  config: AuctionConfig;
  bids: SeedBid[];
  extension?: SeedExtension;
  blocked?: SeedBlocked;
}

const SUPPLIERS = [
  { name: "Blue Dart", code: "BLD" },
  { name: "Delhivery", code: "DLV" },
  { name: "Gati KWE", code: "GAT" },
  { name: "Safexpress", code: "SFX" },
  { name: "TCI Freight", code: "TCI" },
  { name: "VRL Logistics", code: "VRL" },
];

const config = (
  triggerWindowMinutes: number,
  extensionMinutes: number,
): AuctionConfig => ({
  triggerWindowMinutes,
  extensionMinutes,
  triggerOnBid: true,
  triggerOnAnyRankChange: true,
  triggerOnL1Change: true,
});

const AUCTIONS: SeedAuction[] = [
  {
    reference: "RFQ-2609-014",
    name: "Q3 FMCG replenishment",
    origin: "Mumbai",
    destination: "Delhi",
    serviceType: "FTL",
    pickupInDays: 3,
    createdInMin: -240,
    startInMin: -150,
    closeInMin: 8,
    forcedInMin: 48,
    config: config(10, 5),
    extension: {
      fromMin: 3,
      toMin: 8,
      triggerTypes: ["BID_RECEIVED", "ANY_RANK_CHANGE", "L1_RANK_CHANGE"],
      bidIndex: 4,
    },
    bids: [
      {
        supplier: "Delhivery",
        freight: 44_500,
        origin: 6_200,
        destination: 4_800,
        transit: 3,
        validity: 14,
        atMin: -128,
        notes: "Dedicated 32-ft container, dock-to-dock.",
      },
      {
        supplier: "Blue Dart",
        freight: 43_800,
        origin: 6_000,
        destination: 4_600,
        transit: 2,
        validity: 10,
        atMin: -101,
      },
      {
        supplier: "VRL Logistics",
        freight: 42_900,
        origin: 5_800,
        destination: 4_500,
        transit: 3,
        validity: 21,
        atMin: -74,
      },
      {
        supplier: "Delhivery",
        freight: 42_400,
        origin: 5_900,
        destination: 4_400,
        transit: 3,
        validity: 14,
        atMin: -52,
      },
      {
        supplier: "Safexpress",
        freight: 42_100,
        origin: 5_700,
        destination: 4_300,
        transit: 3,
        validity: 15,
        atMin: -2,
        notes: "Includes GPS tracking and proof of delivery.",
      },
    ],
  },
  {
    reference: "RFQ-2609-013",
    name: "Express auto components",
    origin: "Pune",
    destination: "Bengaluru",
    serviceType: "PTL",
    pickupInDays: 2,
    createdInMin: -120,
    startInMin: -40,
    closeInMin: 180,
    forcedInMin: 330,
    config: config(15, 10),
    bids: [
      {
        supplier: "TCI Freight",
        freight: 28_400,
        origin: 3_100,
        destination: 3_500,
        transit: 2,
        validity: 12,
        atMin: -34,
      },
      {
        supplier: "Gati KWE",
        freight: 27_600,
        origin: 3_000,
        destination: 3_400,
        transit: 2,
        validity: 14,
        atMin: -27,
      },
      {
        supplier: "Delhivery",
        freight: 26_900,
        origin: 2_900,
        destination: 3_300,
        transit: 2,
        validity: 14,
        atMin: -18,
      },
      {
        supplier: "VRL Logistics",
        freight: 26_400,
        origin: 2_800,
        destination: 3_200,
        transit: 2,
        validity: 21,
        atMin: -9,
      },
      {
        supplier: "Blue Dart",
        freight: 25_900,
        origin: 2_700,
        destination: 3_100,
        transit: 1,
        validity: 7,
        atMin: -3,
      },
      {
        supplier: "Delhivery",
        freight: 25_500,
        origin: 2_700,
        destination: 3_000,
        transit: 2,
        validity: 14,
        atMin: -1,
      },
    ],
  },
  {
    reference: "RFQ-2609-012",
    name: "Polymer granules inbound",
    origin: "Surat",
    destination: "Nagpur",
    serviceType: "FTL",
    pickupInDays: 4,
    createdInMin: -150,
    startInMin: -90,
    closeInMin: 120,
    forcedInMin: 240,
    config: config(20, 15),
    bids: [
      {
        supplier: "VRL Logistics",
        freight: 38_200,
        origin: 4_100,
        destination: 3_900,
        transit: 2,
        validity: 18,
        atMin: -70,
      },
      {
        supplier: "Safexpress",
        freight: 37_400,
        origin: 4_000,
        destination: 3_800,
        transit: 2,
        validity: 15,
        atMin: -40,
      },
      {
        supplier: "Gati KWE",
        freight: 36_800,
        origin: 3_900,
        destination: 3_700,
        transit: 2,
        validity: 20,
        atMin: -12,
      },
    ],
  },
  {
    reference: "RFQ-2609-011",
    name: "Bulk packaging line-haul",
    origin: "Chennai",
    destination: "Hyderabad",
    serviceType: "FTL",
    pickupInDays: 6,
    createdInMin: -20,
    startInMin: 360,
    closeInMin: 1_800,
    forcedInMin: 2_040,
    config: config(20, 10),
    bids: [],
  },
  {
    reference: "RFQ-2609-010",
    name: "Cold-chain pharma run",
    origin: "Kochi",
    destination: "Coimbatore",
    serviceType: "AIR",
    pickupInDays: 8,
    createdInMin: -10,
    startInMin: 1_380,
    closeInMin: 2_880,
    forcedInMin: 2_940,
    config: config(15, 5),
    bids: [],
  },
  {
    reference: "RFQ-2609-009",
    name: "Textile pallets, mill to hub",
    origin: "Ahmedabad",
    destination: "Jaipur",
    serviceType: "PTL",
    pickupInDays: 1,
    createdInMin: -1_560,
    startInMin: -1_380,
    closeInMin: -120,
    forcedInMin: -60,
    config: config(15, 10),
    bids: [
      {
        supplier: "TCI Freight",
        freight: 34_200,
        origin: 3_800,
        destination: 3_400,
        transit: 2,
        validity: 12,
        atMin: -260,
      },
      {
        supplier: "Gati KWE",
        freight: 33_900,
        origin: 3_700,
        destination: 3_400,
        transit: 2,
        validity: 14,
        atMin: -230,
      },
      {
        supplier: "VRL Logistics",
        freight: 33_100,
        origin: 3_700,
        destination: 3_300,
        transit: 2,
        validity: 20,
        atMin: -190,
      },
      {
        supplier: "Safexpress",
        freight: 32_600,
        origin: 3_600,
        destination: 3_200,
        transit: 2,
        validity: 15,
        atMin: -140,
      },
    ],
  },
  {
    reference: "RFQ-2609-006",
    name: "Project cargo, single lot",
    origin: "Kolkata",
    destination: "Guwahati",
    serviceType: "FTL",
    pickupInDays: 2,
    createdInMin: -2_900,
    startInMin: -2_880,
    closeInMin: -360,
    forcedInMin: -360,
    config: config(15, 10),
    extension: {
      fromMin: -370,
      toMin: -360,
      triggerTypes: ["BID_RECEIVED", "L1_RANK_CHANGE"],
      bidIndex: 3,
    },
    blocked: {
      atMin: -361,
      bidIndex: 4,
      triggerTypes: ["BID_RECEIVED", "L1_RANK_CHANGE"],
    },
    bids: [
      {
        supplier: "Gati KWE",
        freight: 58_000,
        origin: 6_000,
        destination: 5_000,
        transit: 4,
        validity: 10,
        atMin: -800,
      },
      {
        supplier: "VRL Logistics",
        freight: 57_000,
        origin: 5_800,
        destination: 4_900,
        transit: 4,
        validity: 12,
        atMin: -620,
      },
      {
        supplier: "Safexpress",
        freight: 56_200,
        origin: 5_600,
        destination: 4_800,
        transit: 4,
        validity: 14,
        atMin: -500,
      },
      {
        supplier: "Blue Dart",
        freight: 55_400,
        origin: 5_500,
        destination: 4_700,
        transit: 4,
        validity: 9,
        atMin: -375,
      },
      {
        supplier: "TCI Freight",
        freight: 55_000,
        origin: 5_400,
        destination: 4_600,
        transit: 5,
        validity: 12,
        atMin: -361,
      },
    ],
  },
];

function isoDateInDays(now: Date, days: number): string {
  return new Date(now.getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function money(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export async function seedDatabase(options: {
  reset?: boolean;
  force?: boolean;
} = {}): Promise<boolean> {
  const now = new Date();
  const at = (minutes: number) =>
    new Date(now.getTime() + minutes * 60_000);

  return withTransaction(async (client) => {
    if (options.reset) {
      await client.query(
        "TRUNCATE activity_log, auction_extensions, bids, auction_configs, rfqs, suppliers CASCADE",
      );
    }

    const existing = await client.query<{ count: string }>(
      "SELECT count(*) FROM rfqs",
    );
    if (
      Number(existing.rows[0]?.count ?? "0") > 0 &&
      !options.reset &&
      !options.force
    ) {
      return false;
    }

    const supplierIds = new Map<string, string>();
    for (const supplier of SUPPLIERS) {
      const result = await client.query<{ id: string }>(
        `
          INSERT INTO suppliers (name, code)
          VALUES ($1, $2)
          ON CONFLICT (name) DO UPDATE SET code = EXCLUDED.code
          RETURNING id
        `,
        [supplier.name, supplier.code],
      );
      const id = result.rows[0]?.id;
      if (id) supplierIds.set(supplier.name, id);
    }

    for (const auction of AUCTIONS) {
      const pickupDate = isoDateInDays(now, auction.pickupInDays);
      const createdAt = at(auction.createdInMin);
      const inserted = await client.query<{ id: string }>(
        `
          INSERT INTO rfqs (
            reference, name, origin, destination, service_type, pickup_date,
            currency, bid_start_at, bid_close_at, forced_close_at, created_at,
            updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, 'INR', $7, $8, $9, $10, $8)
          RETURNING id
        `,
        [
          auction.reference,
          auction.name,
          auction.origin,
          auction.destination,
          auction.serviceType,
          pickupDate,
          at(auction.startInMin),
          at(auction.closeInMin),
          at(auction.forcedInMin),
          createdAt,
        ],
      );
      const rfqId = inserted.rows[0]?.id;
      if (!rfqId) throw new Error("Seed RFQ insert failed");

      await client.query(
        `
          INSERT INTO auction_configs (
            rfq_id, trigger_window_minutes, extension_minutes,
            trigger_on_bid, trigger_on_any_rank_change, trigger_on_l1_change,
            created_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `,
        [
          rfqId,
          auction.config.triggerWindowMinutes,
          auction.config.extensionMinutes,
          auction.config.triggerOnBid,
          auction.config.triggerOnAnyRankChange,
          auction.config.triggerOnL1Change,
          createdAt,
        ],
      );

      await client.query(
        `
          INSERT INTO activity_log (rfq_id, type, message, metadata, created_at)
          VALUES ($1, 'RFQ_CREATED', $2, $3::jsonb, $4)
        `,
        [
          rfqId,
          `Auction published with a ${auction.config.triggerWindowMinutes}-minute trigger window and ${auction.config.extensionMinutes}-minute extensions.`,
          JSON.stringify({
            triggerWindowMinutes: auction.config.triggerWindowMinutes,
            extensionMinutes: auction.config.extensionMinutes,
            triggerOnBid: auction.config.triggerOnBid,
            triggerOnAnyRankChange: auction.config.triggerOnAnyRankChange,
            triggerOnL1Change: auction.config.triggerOnL1Change,
            currency: "INR",
          }),
          createdAt,
        ],
      );

      const rankingBids: RankingBid[] = [];
      const bidIds: string[] = [];
      const bidTimes: Date[] = [];

      for (const bid of auction.bids) {
        const supplierId = supplierIds.get(bid.supplier);
        if (!supplierId) throw new Error(`Unknown seed supplier ${bid.supplier}`);
        const submittedAt = at(bid.atMin);
        const result = await client.query<{
          id: string;
          total_charges: string;
          submitted_at: Date;
        }>(
          `
            INSERT INTO bids (
              rfq_id, supplier_id, freight_charges, origin_charges,
              destination_charges, transit_days, validity_days, notes, submitted_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, total_charges, submitted_at
          `,
          [
            rfqId,
            supplierId,
            bid.freight,
            bid.origin,
            bid.destination,
            bid.transit,
            bid.validity,
            bid.notes ?? null,
            submittedAt,
          ],
        );

        const row = result.rows[0];
        if (!row) throw new Error("Seed bid insert failed");
        bidIds.push(row.id);
        bidTimes.push(row.submitted_at);

        rankingBids.push({
          id: row.id,
          supplierId,
          totalCharges: Number(row.total_charges),
          submittedAt: row.submitted_at,
        });
        const rankings = rankSuppliers(rankingBids);
        const rank =
          rankings.findIndex((entry) => entry.supplierId === supplierId) + 1;

        await client.query(
          `
            INSERT INTO activity_log (rfq_id, type, message, metadata, created_at)
            VALUES ($1, 'BID_PLACED', $2, $3::jsonb, $4)
          `,
          [
            rfqId,
            `${bid.supplier} quoted ${money(Number(row.total_charges))} · now L${rank}.`,
            JSON.stringify({
              bidId: row.id,
              supplierId,
              supplierName: bid.supplier,
              totalCharges: Number(row.total_charges),
              currency: "INR",
              supplierRank: rank,
            }),
            row.submitted_at,
          ],
        );
      }

      if (auction.extension) {
        const triggerBidId = bidIds[auction.extension.bidIndex];
        const triggeredAt = bidTimes[auction.extension.bidIndex] ?? now;
        const fromCloseAt = at(auction.extension.fromMin);
        const toCloseAt = at(auction.extension.toMin);
        const actualMinutes = Math.round(
          (toCloseAt.getTime() - fromCloseAt.getTime()) / 60_000,
        );
        const minuteLabel = actualMinutes === 1 ? "minute" : "minutes";

        const extensionResult = await client.query<{ id: string }>(
          `
            INSERT INTO auction_extensions (
              rfq_id, bid_id, trigger_types, from_close_at, to_close_at,
              extension_minutes, created_at
            )
            VALUES ($1, $2, $3::text[], $4, $5, $6, $7)
            RETURNING id
          `,
          [
            rfqId,
            triggerBidId ?? null,
            auction.extension.triggerTypes,
            fromCloseAt,
            toCloseAt,
            actualMinutes,
            triggeredAt,
          ],
        );

        await client.query(
          `
            INSERT INTO activity_log (rfq_id, type, message, metadata, created_at)
            VALUES ($1, 'AUCTION_EXTENDED', $2, $3::jsonb, $4)
          `,
          [
            rfqId,
            `Bid close extended by ${actualMinutes} ${minuteLabel}: ${describeTriggers(auction.extension.triggerTypes)}.`,
            JSON.stringify({
              extensionId: extensionResult.rows[0]?.id ?? null,
              bidId: triggerBidId ?? null,
              fromCloseAt: fromCloseAt.toISOString(),
              toCloseAt: toCloseAt.toISOString(),
              triggerTypes: auction.extension.triggerTypes,
              extensionMinutes: actualMinutes,
            }),
            new Date(triggeredAt.getTime() + 1),
          ],
        );
      }

      if (auction.blocked) {
        const triggerBidId = bidIds[auction.blocked.bidIndex];
        const blockedAt =
          bidTimes[auction.blocked.bidIndex] ?? at(auction.blocked.atMin);
        await client.query(
          `
            INSERT INTO activity_log (rfq_id, type, message, metadata, created_at)
            VALUES ($1, 'EXTENSION_BLOCKED', $2, $3::jsonb, $4)
          `,
          [
            rfqId,
            "An extension trigger matched, but the auction is already at its forced close ceiling.",
            JSON.stringify({
              bidId: triggerBidId ?? null,
              triggerTypes: auction.blocked.triggerTypes,
              forcedCloseAt: at(auction.forcedInMin).toISOString(),
            }),
            new Date(blockedAt.getTime() + 1),
          ],
        );
      }
    }

    return true;
  });
}

