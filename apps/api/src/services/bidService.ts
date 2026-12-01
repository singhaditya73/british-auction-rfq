import type {
  AuctionConfig,
  AuctionStatus,
  BidDto,
  ExtensionOutcome,
  PlaceBidInput,
  PlaceBidResult,
  Supplier,
} from "@gavel/shared";
import { withTransaction } from "../db/pool";
import {
  deriveStatus,
  evaluateExtension,
  rankSuppliers,
  rankingOrder,
  type RankingBid,
} from "../domain/auction";
import { HttpError } from "../http/errors";
import { assertActiveForBidding } from "./rfqService";
import { describeTriggers, formatMoney } from "./format";

interface LockedRfqRow {
  id: string;
  reference: string;
  currency: string;
  bid_start_at: Date;
  bid_close_at: Date;
  forced_close_at: Date;
  trigger_window_minutes: number;
  extension_minutes: number;
  trigger_on_bid: boolean;
  trigger_on_any_rank_change: boolean;
  trigger_on_l1_change: boolean;
  server_time: Date;
}

interface PreviousBidRow {
  id: string;
  supplier_id: string;
  total_charges: string;
  submitted_at: Date;
}

interface InsertedBidRow {
  id: string;
  rfq_id: string;
  supplier_id: string;
  freight_charges: string;
  origin_charges: string;
  destination_charges: string;
  total_charges: string;
  transit_days: number;
  validity_days: number;
  notes: string | null;
  submitted_at: Date;
}

export async function placeBid(
  rfqId: string,
  input: PlaceBidInput,
): Promise<PlaceBidResult> {
  return withTransaction(async (client) => {
    const rfqResult = await client.query<LockedRfqRow>(
      `
        SELECT
          r.id, r.reference, r.currency, r.bid_start_at, r.bid_close_at,
          r.forced_close_at, c.trigger_window_minutes, c.extension_minutes,
          c.trigger_on_bid, c.trigger_on_any_rank_change, c.trigger_on_l1_change,
          clock.now AS server_time
        FROM rfqs r
        JOIN auction_configs c ON c.rfq_id = r.id
        CROSS JOIN (SELECT now() AS now) clock
        WHERE r.id = $1
        FOR UPDATE OF r
      `,
      [rfqId],
    );

    const rfq = rfqResult.rows[0];
    if (!rfq) throw new HttpError(404, "NOT_FOUND", "Auction not found");

    const serverTime = rfq.server_time;
    const status: AuctionStatus = deriveStatus(
      {
        bidStartAt: rfq.bid_start_at,
        bidCloseAt: rfq.bid_close_at,
        forcedCloseAt: rfq.forced_close_at,
      },
      serverTime,
    );
    assertActiveForBidding(
      status,
      serverTime,
      rfq.bid_close_at,
      rfq.forced_close_at,
    );

    const supplierResult = await client.query<Supplier>(
      "SELECT id, name, code FROM suppliers WHERE id = $1",
      [input.supplierId],
    );
    const supplier = supplierResult.rows[0];
    if (!supplier) {
      throw new HttpError(
        400,
        "UNKNOWN_SUPPLIER",
        "That supplier does not exist.",
      );
    }

    const previousResult = await client.query<PreviousBidRow>(
      `
        SELECT id, supplier_id, total_charges, submitted_at
        FROM bids
        WHERE rfq_id = $1
        ORDER BY total_charges ASC, submitted_at ASC, id ASC
      `,
      [rfqId],
    );

    const previousBids: RankingBid[] = previousResult.rows.map((bid) => ({
      id: bid.id,
      supplierId: bid.supplier_id,
      totalCharges: Number(bid.total_charges),
      submittedAt: bid.submitted_at,
    }));
    const previousRankings = rankSuppliers(previousBids);
    const previousOrder = rankingOrder(previousRankings);
    const previousRankIndex = previousOrder.indexOf(supplier.id);
    const previousRank = previousRankIndex === -1 ? null : previousRankIndex + 1;
    const previousBest = previousRankings.find(
      (ranking) => ranking.supplierId === supplier.id,
    );

    const total =
      input.freightCharges + input.originCharges + input.destinationCharges;

    if (previousBest && total >= previousBest.totalCharges) {
      throw new HttpError(
        409,
        "QUOTE_NOT_LOWER",
        `Your new quote must be lower than your previous quote of ${formatMoney(previousBest.totalCharges, rfq.currency.trim())}.`,
      );
    }

    const insertedResult = await client.query<InsertedBidRow>(
      `
        INSERT INTO bids (
          rfq_id, supplier_id, freight_charges, origin_charges,
          destination_charges, transit_days, validity_days, notes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING
          id, rfq_id, supplier_id, freight_charges, origin_charges,
          destination_charges, total_charges, transit_days, validity_days,
          notes, submitted_at
      `,
      [
        rfqId,
        supplier.id,
        input.freightCharges,
        input.originCharges,
        input.destinationCharges,
        input.transitDays,
        input.validityDays,
        input.notes?.trim() ? input.notes.trim() : null,
      ],
    );

    const inserted = insertedResult.rows[0];
    if (!inserted) throw new Error("Bid insert returned no row");

    const insertedTotal = Number(inserted.total_charges);
    const nextBids: RankingBid[] = [
      ...previousBids,
      {
        id: inserted.id,
        supplierId: supplier.id,
        totalCharges: insertedTotal,
        submittedAt: inserted.submitted_at,
      },
    ];
    const nextRankings = rankSuppliers(nextBids);
    const nextOrder = rankingOrder(nextRankings);
    const supplierRank = nextOrder.indexOf(supplier.id) + 1;

    const config: AuctionConfig = {
      triggerWindowMinutes: rfq.trigger_window_minutes,
      extensionMinutes: rfq.extension_minutes,
      triggerOnBid: rfq.trigger_on_bid,
      triggerOnAnyRankChange: rfq.trigger_on_any_rank_change,
      triggerOnL1Change: rfq.trigger_on_l1_change,
    };

    const decision = evaluateExtension({
      now: serverTime,
      bidCloseAt: rfq.bid_close_at,
      forcedCloseAt: rfq.forced_close_at,
      config,
      previousOrder,
      nextOrder,
    });

    const currency = rfq.currency.trim();
    let extensionId: string | null = null;

    if (decision.extended) {
      await client.query(
        "UPDATE rfqs SET bid_close_at = $2, updated_at = now() WHERE id = $1",
        [rfqId, decision.newCloseAt],
      );

      const actualMinutes = Math.max(
        1,
        Math.round(
          (decision.newCloseAt.getTime() - rfq.bid_close_at.getTime()) / 60_000,
        ),
      );
      const minuteLabel = actualMinutes === 1 ? "minute" : "minutes";

      const extensionResult = await client.query<{ id: string }>(
        `
          INSERT INTO auction_extensions (
            rfq_id, bid_id, trigger_types, from_close_at, to_close_at,
            extension_minutes
          )
          VALUES ($1, $2, $3::text[], $4, $5, $6)
          RETURNING id
        `,
        [
          rfqId,
          inserted.id,
          decision.reasons,
          rfq.bid_close_at,
          decision.newCloseAt,
          actualMinutes,
        ],
      );
      extensionId = extensionResult.rows[0]?.id ?? null;

      await logActivity(client, {
        rfqId,
        type: "AUCTION_EXTENDED",
        message: `Bid close extended by ${actualMinutes} ${minuteLabel}: ${describeTriggers(decision.reasons)}.`,
        metadata: {
          extensionId,
          bidId: inserted.id,
          supplierId: supplier.id,
          supplierName: supplier.name,
          fromCloseAt: rfq.bid_close_at.toISOString(),
          toCloseAt: decision.newCloseAt.toISOString(),
          triggerTypes: decision.reasons,
          extensionMinutes: actualMinutes,
        },
        createdAt: new Date(serverTime.getTime() + 1),
      });
    } else if (decision.cappedByForcedClose) {
      await logActivity(client, {
        rfqId,
        type: "EXTENSION_BLOCKED",
        message:
          "An extension trigger matched, but the auction is already at its forced close ceiling.",
        metadata: {
          bidId: inserted.id,
          supplierId: supplier.id,
          supplierName: supplier.name,
          triggerTypes: decision.reasons,
          forcedCloseAt: rfq.forced_close_at.toISOString(),
        },
        createdAt: new Date(serverTime.getTime() + 1),
      });
    }

    await logActivity(client, {
      rfqId,
      type: "BID_PLACED",
      message: `${supplier.name} quoted ${formatMoney(insertedTotal, currency)} · now L${supplierRank}.`,
      metadata: {
        bidId: inserted.id,
        supplierId: supplier.id,
        supplierName: supplier.name,
        totalCharges: insertedTotal,
        currency,
        supplierRank,
        previousRank,
        triggerTypes: decision.reasons,
        extended: decision.extended,
      },
      createdAt: inserted.submitted_at,
    });

    const bid: BidDto = {
      id: inserted.id,
      rfqId: inserted.rfq_id,
      supplier,
      freightCharges: Number(inserted.freight_charges),
      originCharges: Number(inserted.origin_charges),
      destinationCharges: Number(inserted.destination_charges),
      totalCharges: insertedTotal,
      transitDays: inserted.transit_days,
      validityDays: inserted.validity_days,
      notes: inserted.notes,
      submittedAt: inserted.submitted_at.toISOString(),
    };

    const extension: ExtensionOutcome = {
      extended: decision.extended,
      reasons: decision.reasons,
      fromCloseAt: rfq.bid_close_at.toISOString(),
      toCloseAt: decision.newCloseAt.toISOString(),
      cappedByForcedClose: decision.cappedByForcedClose,
    };

    return {
      bid,
      supplierRank,
      extension,
      serverTime: serverTime.toISOString(),
    };
  });
}

interface LogActivityInput {
  rfqId: string;
  type: "RFQ_CREATED" | "BID_PLACED" | "AUCTION_EXTENDED" | "EXTENSION_BLOCKED";
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

async function logActivity(
  client: { query: (sql: string, values?: unknown[]) => Promise<unknown> },
  input: LogActivityInput,
): Promise<void> {
  await client.query(
    `
      INSERT INTO activity_log (rfq_id, type, message, metadata, created_at)
      VALUES ($1, $2, $3, $4::jsonb, $5)
    `,
    [
      input.rfqId,
      input.type,
      input.message,
      JSON.stringify(input.metadata),
      input.createdAt,
    ],
  );
}
