import { useState } from "react";
import type { BidDto, RfqDetail, Supplier } from "@gavel/shared";
import {
  formatMoney,
  formatRelative,
  formatTime,
  pluralize,
} from "../lib/format";
import { useNow } from "../lib/useNow";
import { cn } from "../lib/cn";
import { EmptyState, SupplierAvatar } from "./EmptyState";
import { GavelIcon } from "./Icons";

type View = "leaderboard" | "all";

export function Leaderboard({ auction }: { auction: RfqDetail }) {
  const [view, setView] = useState<View>("leaderboard");
  const now = useNow();
  const isClosed =
    auction.status === "CLOSED" || auction.status === "FORCE_CLOSED";

  return (
    <section className="panel" aria-label="Supplier quotes">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-4 pb-0 pt-4 sm:px-5">
        <div className="pb-3">
          <h2 className="font-serif text-[24px] leading-none text-ink">
            The bidding floor
          </h2>
          <p className="mt-1.5 text-[11px] text-muted">
            {view === "leaderboard"
              ? "Best quote per supplier, ranked by landed total."
              : "Every submission, ordered by landed total."}
          </p>
        </div>
        <div className="flex items-center gap-4" role="tablist" aria-label="Quote view">
          <button
            type="button"
            role="tab"
            aria-selected={view === "leaderboard"}
            onClick={() => setView("leaderboard")}
            className={cn(
              "flex items-baseline gap-1.5 border-b-2 pb-3 text-[12px] font-medium transition-colors",
              view === "leaderboard"
                ? "border-forest text-ink"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            Leaderboard
            <span className="font-mono text-[9.5px] text-muted">
              {auction.leaderboard.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "all"}
            onClick={() => setView("all")}
            className={cn(
              "flex items-baseline gap-1.5 border-b-2 pb-3 text-[12px] font-medium transition-colors",
              view === "all"
                ? "border-forest text-ink"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            All quotes
            <span className="font-mono text-[9.5px] text-muted">
              {auction.bids.length}
            </span>
          </button>
        </div>
      </div>

      {auction.bids.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="The floor is quiet"
            description="No quotes have been submitted yet. Once suppliers quote, their ranks and charge breakdowns appear here."
          />
        </div>
      ) : (
        <>
          <div className="divide-y divide-line md:hidden">
            {view === "leaderboard"
              ? auction.leaderboard.map((entry) => (
                  <MobileQuoteCard
                    key={entry.supplier.id}
                    rankLabel={`L${entry.rank}`}
                    supplier={entry.supplier}
                    total={entry.totalCharges}
                    freight={entry.freightCharges}
                    origin={entry.originCharges}
                    destination={entry.destinationCharges}
                    transitDays={entry.transitDays}
                    validityDays={entry.validityDays}
                    placedAt={entry.placedAt}
                    meta={pluralize(entry.bidCount, "quote")}
                    leader={entry.isLeader}
                    isClosed={isClosed}
                    currency={auction.currency}
                    now={now}
                  />
                ))
              : auction.bids.map((bid, index) => (
                  <MobileQuoteCard
                    key={bid.id}
                    rankLabel={String(index + 1).padStart(2, "0")}
                    supplier={bid.supplier}
                    total={bid.totalCharges}
                    freight={bid.freightCharges}
                    origin={bid.originCharges}
                    destination={bid.destinationCharges}
                    transitDays={bid.transitDays}
                    validityDays={bid.validityDays}
                    placedAt={bid.submittedAt}
                    notes={bid.notes}
                    currency={auction.currency}
                    now={now}
                  />
                ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <div className="min-w-[820px]">
              <div className="grid grid-cols-[44px_minmax(0,1.35fr)_140px_minmax(0,0.85fr)_120px_118px] gap-4 border-b border-line bg-paper-deep/40 px-5 py-2.5">
                {[
                  view === "leaderboard" ? "Rank" : "No.",
                  "Supplier",
                  "Landed total",
                  "Charge split",
                  "Terms",
                  "Received",
                ].map((heading) => (
                  <span key={heading} className="eyebrow">
                    {heading}
                  </span>
                ))}
              </div>

              {view === "leaderboard"
                ? auction.leaderboard.map((entry) => (
                    <div
                      key={entry.supplier.id}
                      className={cn(
                        "grid grid-cols-[44px_minmax(0,1.35fr)_140px_minmax(0,0.85fr)_120px_118px] items-center gap-4 border-b border-line px-5 py-3.5 last:border-b-0",
                        entry.isLeader && "border-l-2 border-l-amber bg-[#fbf7eb] pl-[18px]",
                      )}
                    >
                      <span
                        className={cn(
                          "rank-badge",
                          entry.isLeader && "rank-badge-leader",
                        )}
                      >
                        L{entry.rank}
                      </span>

                      <div className="flex min-w-0 items-center gap-2.5">
                        <SupplierAvatar name={entry.supplier.name} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-[13px] font-semibold text-ink">
                              {entry.supplier.name}
                            </p>
                            {entry.isLeader && (
                              <span className="border border-[#d9c79c] bg-[#f6eed7] px-1 py-[1px] font-mono text-[8px] uppercase tracking-[0.07em] text-[#8a6520]">
                                {isClosed ? "Winner" : "Leading"}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-muted">
                            <span className="font-mono uppercase">
                              {entry.supplier.code}
                            </span>
                            <span className="text-line-strong"> · </span>
                            {pluralize(entry.bidCount, "quote")}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="mono text-[14.5px] font-medium leading-none tracking-[-0.02em] text-ink">
                          {formatMoney(entry.totalCharges, auction.currency)}
                        </p>
                        <p className="mt-1 text-[9px] uppercase tracking-[0.06em] text-muted">
                          All-in
                        </p>
                      </div>

                      <ChargeSplit
                        freight={entry.freightCharges}
                        origin={entry.originCharges}
                        destination={entry.destinationCharges}
                        currency={auction.currency}
                      />

                      <div className="text-[10.5px] leading-4 text-ink-soft">
                        <p>{pluralize(entry.transitDays, "day")} transit</p>
                        <p className="text-muted">
                          {entry.validityDays} day validity
                        </p>
                      </div>

                      <div className="text-[10.5px] leading-4 text-ink-soft">
                        <p>{formatTime(entry.placedAt)}</p>
                        <p className="text-muted">
                          {formatRelative(entry.placedAt, now)}
                        </p>
                      </div>
                    </div>
                  ))
                : auction.bids.map((bid, index) => (
                    <AllQuoteRow
                      key={bid.id}
                      bid={bid}
                      index={index}
                      currency={auction.currency}
                      now={now}
                    />
                  ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/40 px-5 py-3 text-[10.5px] text-muted">
            <span className="flex items-center gap-1.5">
              <GavelIcon className="size-3.5 text-moss" />
              {view === "leaderboard"
                ? "Ties are broken by the earlier submission."
                : "Newest quotes may sit above or below a supplier's previous quote."}
            </span>
            <span className="font-mono uppercase tracking-[0.06em]">
              {pluralize(auction.bids.length, "submission")}
            </span>
          </div>
        </>
      )}
    </section>
  );
}

function ChargeSplit({
  freight,
  origin,
  destination,
  currency,
}: {
  freight: number;
  origin: number;
  destination: number;
  currency: string;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {([
        ["FRT", freight],
        ["ORG", origin],
        ["DST", destination],
      ] satisfies Array<[string, number]>).map(([label, value]) => (
        <div key={label}>
          <p className="font-mono text-[8px] uppercase tracking-[0.06em] text-muted">
            {label}
          </p>
          <p className="mono mt-0.5 text-[9.5px] leading-none text-ink-soft">
            {formatMoney(value, currency)}
          </p>
        </div>
      ))}
    </div>
  );
}

function MobileQuoteCard({
  rankLabel,
  supplier,
  total,
  freight,
  origin,
  destination,
  transitDays,
  validityDays,
  placedAt,
  meta,
  notes,
  leader = false,
  isClosed = false,
  currency,
  now,
}: {
  rankLabel: string;
  supplier: Supplier;
  total: number;
  freight: number;
  origin: number;
  destination: number;
  transitDays: number;
  validityDays: number;
  placedAt: string;
  meta?: string;
  notes?: string | null;
  leader?: boolean;
  isClosed?: boolean;
  currency: string;
  now: number;
}) {
  return (
    <div
      className={cn(
        "px-4 py-3.5",
        leader && "border-l-2 border-l-amber bg-[#fbf7eb] pl-[14px]",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "rank-badge mt-0.5",
            leader && "rank-badge-leader",
          )}
        >
          {rankLabel}
        </span>
        <SupplierAvatar name={supplier.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-[13px] font-semibold text-ink">
              {supplier.name}
            </p>
            {leader && (
              <span className="border border-[#d9c79c] bg-[#f6eed7] px-1 py-[1px] font-mono text-[8px] uppercase tracking-[0.07em] text-[#8a6520]">
                {isClosed ? "Winner" : "Leading"}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate font-mono text-[9.5px] uppercase tracking-[0.04em] text-muted">
            {supplier.code}
            {meta && <span> · {meta}</span>}
            {notes && (
              <span className="ml-1 normal-case tracking-normal text-muted/80">
                · {notes}
              </span>
            )}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="mono text-[14.5px] font-medium leading-none tracking-[-0.02em] text-ink">
            {formatMoney(total, currency)}
          </p>
          <p className="mt-1 text-[8.5px] uppercase tracking-[0.06em] text-muted">
            All-in
          </p>
        </div>
      </div>

      <div className="mt-3 border-t border-line/70 pt-2.5">
        <ChargeSplit
          freight={freight}
          origin={origin}
          destination={destination}
          currency={currency}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[10px] text-muted">
        <span>
          {pluralize(transitDays, "day")} transit · {validityDays} day validity
        </span>
        <span>
          {formatTime(placedAt)} · {formatRelative(placedAt, now)}
        </span>
      </div>
    </div>
  );
}

function AllQuoteRow({
  bid,
  index,
  currency,
  now,
}: {
  bid: BidDto;
  index: number;
  currency: string;
  now: number;
}) {
  return (
    <div className="grid grid-cols-[44px_minmax(0,1.35fr)_140px_minmax(0,0.85fr)_120px_118px] items-center gap-4 border-b border-line px-5 py-3.5 last:border-b-0">
      <span className="rank-badge">
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="flex min-w-0 items-center gap-2.5">
        <SupplierAvatar name={bid.supplier.name} />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink">
            {bid.supplier.name}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10px] uppercase text-muted">
            {bid.supplier.code}
            {bid.notes && (
              <span className="ml-1.5 normal-case tracking-normal text-muted/80">
                · {bid.notes}
              </span>
            )}
          </p>
        </div>
      </div>
      <div>
        <p className="mono text-[14px] font-medium leading-none tracking-[-0.02em] text-ink">
          {formatMoney(bid.totalCharges, currency)}
        </p>
        <p className="mt-1 text-[9px] uppercase tracking-[0.06em] text-muted">
          All-in
        </p>
      </div>
      <ChargeSplit
        freight={bid.freightCharges}
        origin={bid.originCharges}
        destination={bid.destinationCharges}
        currency={currency}
      />
      <div className="text-[10.5px] leading-4 text-ink-soft">
        <p>{pluralize(bid.transitDays, "day")} transit</p>
        <p className="text-muted">{bid.validityDays} day validity</p>
      </div>
      <div className="text-[10.5px] leading-4 text-ink-soft">
        <p>{formatTime(bid.submittedAt)}</p>
        <p className="text-muted">{formatRelative(bid.submittedAt, now)}</p>
      </div>
    </div>
  );
}
