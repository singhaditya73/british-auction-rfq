import type { RfqDetail, TriggerType } from "@gavel/shared";
import { TRIGGER_LABELS } from "@gavel/shared";
import { useNow } from "../lib/useNow";
import {
  formatDateTimeShort,
  formatTime,
  pluralize,
} from "../lib/format";
import { Countdown } from "./Countdown";
import { cn } from "../lib/cn";

export function AuctionClock({ auction }: { auction: RfqDetail }) {
  const now = useNow();
  const close = auction.bidCloseAt;
  const isActive = auction.status === "ACTIVE";
  const isScheduled = auction.status === "SCHEDULED";
  const windowOpens = auction.triggerWindowOpensAt;

  const headroomMinutes = Math.max(
    0,
    Math.round(
      (new Date(auction.forcedCloseAt).getTime() -
        new Date(auction.bidCloseAt).getTime()) /
        60_000,
    ),
  );

  const triggers: TriggerType[] = [
    ...(auction.config.triggerOnBid ? (["BID_RECEIVED"] as const) : []),
    ...(auction.config.triggerOnAnyRankChange
      ? (["ANY_RANK_CHANGE"] as const)
      : []),
    ...(auction.config.triggerOnL1Change ? (["L1_RANK_CHANGE"] as const) : []),
  ];

  return (
    <section
      className="clock-panel border-t-[3px] border-t-amber"
      aria-label="Auction clock"
    >
      <div className="relative z-10 grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,0.65fr))] lg:gap-0">
        <div className="lg:pr-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="eyebrow text-cream/60">
              {isActive
                ? "Time remaining"
                : isScheduled
                  ? "Bidding opens in"
                  : "Auction state"}
            </span>
            {auction.isInTriggerWindow && (
              <span className="inline-flex items-center gap-1.5 border border-amber/40 bg-amber/15 px-1.5 py-[3px] font-mono text-[8.5px] uppercase tracking-[0.1em] text-[#f1c47f]">
                <span className="status-dot live-ping" />
                Trigger window open
              </span>
            )}
          </div>

          <div className="mt-2 flex items-baseline gap-2">
            {isActive ? (
              <Countdown
                target={close}
                now={now}
                endedLabel="00:00"
                className="text-[42px] font-medium leading-[0.95] tracking-[-0.055em] text-cream sm:text-[52px]"
              />
            ) : isScheduled ? (
              <Countdown
                target={auction.bidStartAt}
                now={now}
                endedLabel="Opening"
                className="text-[42px] font-medium leading-[0.95] tracking-[-0.055em] text-cream sm:text-[52px]"
              />
            ) : (
              <span className="font-serif text-[38px] leading-none tracking-[-0.01em] text-cream sm:text-[46px]">
                {auction.status === "FORCE_CLOSED"
                  ? "Force-closed"
                  : "Closed"}
              </span>
            )}
          </div>

          <p className="mt-2.5 max-w-[360px] text-[11.5px] leading-[1.55] text-cream/60">
            {isActive
              ? `Closes at ${formatTime(close)} · ${
                  auction.isInTriggerWindow
                    ? `the trigger window is live until ${formatTime(close)}`
                    : `window opens at ${formatTime(windowOpens)}`
                }`
              : isScheduled
                ? `Bidding starts ${formatDateTimeShort(auction.bidStartAt)}. The trigger window opens at ${formatTime(windowOpens)}.`
                : auction.status === "FORCE_CLOSED"
                  ? `Stopped at the forced ceiling · ${formatDateTimeShort(auction.forcedCloseAt)}.`
                  : `Closed naturally at ${formatDateTimeShort(close)}.`}
          </p>
        </div>

        <ClockFact
          label="Current close"
          value={formatTime(close)}
          note={formatDateTimeShort(close)}
        />
        <ClockFact
          label="Forced close"
          value={formatTime(auction.forcedCloseAt)}
          note="Hard ceiling"
        />
        <ClockFact
          label="Extension headroom"
          value={`${headroomMinutes} min`}
          note={`${pluralize(auction.extensionCount, "extension")} so far`}
        />
      </div>

      <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-cream/10 px-5 py-3 text-[10px] text-cream/55 sm:px-6">
        <span>
          Monitors final{" "}
          <span className="font-mono text-cream/80">
            {auction.config.triggerWindowMinutes} min
          </span>
        </span>
        <span className="text-cream/20">/</span>
        <span>
          Adds{" "}
          <span className="font-mono text-cream/80">
            +{auction.config.extensionMinutes} min
          </span>
        </span>
        <span className="text-cream/20">/</span>
        <span className="flex flex-wrap items-center gap-1.5">
          {triggers.map((trigger) => (
            <span
              key={trigger}
              className={cn(
                "border border-cream/15 px-1.5 py-[2px] font-mono text-[8.5px] uppercase tracking-[0.06em] text-cream/70",
              )}
            >
              {TRIGGER_LABELS[trigger]}
            </span>
          ))}
        </span>
        <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.08em] text-cream/60 sm:inline">
          Never past {formatTime(auction.forcedCloseAt)}
        </span>
      </div>
    </section>
  );
}

function ClockFact({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="border-t border-cream/10 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
      <span className="eyebrow text-cream/60">{label}</span>
      <p className="mono mt-2 text-[21px] leading-none tracking-[-0.03em] text-cream">
        {value}
      </p>
      <p className="mt-1.5 text-[10px] text-cream/60">{note}</p>
    </div>
  );
}
